import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit.service';
import { AnalyzeRequirementsDto, CreateExecutionDto } from './qa.dto';

const OUTCOME_NEGATIVE = /\b(not allowed|must not|never|reject(?:ed|s)?|deny|denied|block(?:ed|s)?|prevent(?:ed|s)?|forbidden|disallow(?:ed|s)?)\b/i;
const OUTCOME_POSITIVE = /\b(allowed|accepted|permitted|succeed(?:s|ed)?|enabled|created successfully)\b/i;
const SUBJECT_STOP_WORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'being', 'been', 'must', 'should', 'shall',
  'when', 'if', 'then', 'given', 'and', 'or', 'for', 'to', 'of', 'in', 'on', 'with', 'without',
  'not', 'never', 'allowed', 'accepted', 'permitted', 'succeed', 'succeeds', 'succeeded', 'enabled',
  'created', 'successfully', 'reject', 'rejects', 'rejected', 'deny', 'denied', 'block', 'blocked',
  'prevent', 'prevents', 'prevented', 'forbidden', 'disallowed', 'mustn', 'cannot', 'can', 'may',
]);

function contradictionCandidates(criteria: string[]) {
  const candidates: Array<{ first: number; second: number; overlap: number }> = [];
  const subjects = criteria.map((criterion) => new Set(
    criterion.toLowerCase().match(/[a-z0-9]+/g)?.filter((word) => word.length > 2 && !SUBJECT_STOP_WORDS.has(word)) || [],
  ));
  const outcomes = criteria.map((criterion) => OUTCOME_NEGATIVE.test(criterion) ? 'NEGATIVE' : OUTCOME_POSITIVE.test(criterion) ? 'POSITIVE' : 'NEUTRAL');
  for (let first = 0; first < criteria.length; first += 1) {
    for (let second = first + 1; second < criteria.length; second += 1) {
      if (outcomes[first] === 'NEUTRAL' || outcomes[second] === 'NEUTRAL' || outcomes[first] === outcomes[second]) continue;
      const a = subjects[first];
      const b = subjects[second];
      const intersection = [...a].filter((word) => b.has(word)).length;
      const union = new Set([...a, ...b]).size;
      const overlap = union ? intersection / union : 0;
      // Only surface high-similarity pairs as review candidates; this is a heuristic,
      // not a semantic proof that two requirements contradict each other.
      if (intersection >= 2 && overlap >= 0.75) candidates.push({ first, second, overlap });
    }
  }
  return candidates;
}

@Injectable()
export class QaService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  analyze(input: AnalyzeRequirementsDto) {
    const criteria = input.acceptanceCriteria.map((x) => x.trim()).filter(Boolean);
    const findings: Array<{ severity: 'HIGH' | 'MEDIUM' | 'LOW'; category: string; issue: string; recommendation: string }> = [];
    const story = input.userStory.toLowerCase();
    if (!/as\s+(a|an|the)\s+/.test(story)) findings.push({ severity: 'MEDIUM', category: 'Story structure', issue: 'The user story does not clearly identify a persona using “As a …”.', recommendation: 'Name the primary actor so authorization and acceptance tests can be derived.' });
    if (!/i want|i need|i can/.test(story)) findings.push({ severity: 'MEDIUM', category: 'Story structure', issue: 'The user story does not state the requested capability.', recommendation: 'Describe the capability using “I want …” or “I need …”.' });
    if (!/so that|because/.test(story)) findings.push({ severity: 'LOW', category: 'Business value', issue: 'The business outcome is not stated.', recommendation: 'Add the user or business value after “so that”.' });
    if (criteria.length === 0) findings.push({ severity: 'HIGH', category: 'Acceptance criteria', issue: 'No acceptance criteria were supplied.', recommendation: 'Add observable Given/When/Then or equivalent pass/fail conditions.' });
    const vague = /\b(quickly|fast|easy|simple|appropriate|soon|etc\.?|user-friendly|seamless)\b/i;
    criteria.forEach((criterion, index) => {
      if (vague.test(criterion)) findings.push({ severity: 'MEDIUM', category: 'Ambiguity', issue: `Criterion ${index + 1} contains subjective wording: “${criterion}”.`, recommendation: 'Replace subjective wording with a measurable threshold, state, time or numeric range.' });
      if (!/\b(when|if|within|must|shall|should|equals|less than|greater than|at least|exactly|returns|displays|creates|rejects|prevents)\b/i.test(criterion)) {
        findings.push({ severity: 'LOW', category: 'Testability', issue: `Criterion ${index + 1} may not define an observable result.`, recommendation: 'State an expected system response that can be asserted by a test.' });
      }
    });
    if (criteria.length > 0 && !criteria.some((x) => /invalid|fail|reject|error|unauthorized|conflict|not allowed/i.test(x))) {
      findings.push({ severity: 'MEDIUM', category: 'Negative paths', issue: 'No negative or error-path acceptance criterion is apparent.', recommendation: 'Add invalid-input, permission-denied and conflict scenarios where relevant.' });
    }
    for (const pair of contradictionCandidates(criteria)) {
      findings.push({
        severity: 'MEDIUM',
        category: 'Contradiction candidate',
        issue: `Criteria ${pair.first + 1} and ${pair.second + 1} use opposing outcomes for a highly similar subject: “${criteria[pair.first]}” / “${criteria[pair.second]}”.`,
        recommendation: 'Ask the product owner to confirm the intended rule and rewrite the pair so valid and invalid conditions are explicit. This is a heuristic candidate that requires human confirmation.',
      });
    }
    if (!input.businessRules?.trim()) findings.push({ severity: 'MEDIUM', category: 'Business rules', issue: 'No explicit business rules were supplied.', recommendation: 'List limits, role permissions, state transitions, timing rules and calculation rules.' });
    if (!input.constraints?.trim()) findings.push({ severity: 'LOW', category: 'Constraints', issue: 'No constraints were supplied.', recommendation: 'Record performance, browser, security, integration and operational constraints.' });

    const high = findings.filter((x) => x.severity === 'HIGH').length;
    const medium = findings.filter((x) => x.severity === 'MEDIUM').length;
    const low = findings.filter((x) => x.severity === 'LOW').length;
    return {
      title: input.title,
      summary: { criteriaReviewed: criteria.length, findings: findings.length, high, medium, low },
      findings,
      scopeNotice: 'Deterministic heuristic analysis. Review findings with a product owner; this is not an LLM judgement or a substitute for human approval.',
    };
  }

  generateScenarios(input: AnalyzeRequirementsDto) {
    const criteria = input.acceptanceCriteria.map((x) => x.trim()).filter(Boolean);
    if (!criteria.length) throw new BadRequestException('At least one acceptance criterion is required');
    const rows: Array<{ id: string; category: string; title: string; preconditions: string; steps: string[]; expected: string; priority: string }> = [];
    criteria.forEach((criterion, index) => {
      rows.push({ id: `TC-${String(index + 1).padStart(3, '0')}-P`, category: 'Positive', title: `Verify criterion ${index + 1} succeeds`, preconditions: 'Actor is authenticated and required master data exists.', steps: [`Execute the workflow described by: ${criterion}`], expected: 'The system satisfies the stated acceptance criterion and persists the expected state.', priority: 'HIGH' });
      rows.push({ id: `TC-${String(index + 1).padStart(3, '0')}-N`, category: 'Negative', title: `Verify invalid or unauthorized variant of criterion ${index + 1}`, preconditions: 'Use invalid input or an actor without the required permission.', steps: ['Submit the invalid or unauthorized request.', 'Inspect the response and persisted state.'], expected: 'The system rejects the request with a safe, actionable error and does not persist a partial change.', priority: 'HIGH' });
      rows.push({ id: `TC-${String(index + 1).padStart(3, '0')}-B`, category: 'Boundary', title: `Verify boundary values for criterion ${index + 1}`, preconditions: 'Use values at, immediately below and immediately above the defined boundary.', steps: ['Submit minimum valid value.', 'Submit maximum valid value.', 'Submit one value outside each boundary.'], expected: 'Boundary values follow the business rule exactly; out-of-range values are rejected.', priority: 'MEDIUM' });
      rows.push({ id: `TC-${String(index + 1).padStart(3, '0')}-V`, category: 'Validation', title: `Verify input validation for criterion ${index + 1}`, preconditions: 'Prepare missing, malformed, incorrectly typed and whitespace-only input variants where applicable.', steps: ['Submit each invalid input variant.', 'Inspect validation messages and response status.', 'Verify no invalid record or partial state is persisted.'], expected: 'Invalid input is rejected at the API boundary with a clear validation response; valid input remains accepted.', priority: 'HIGH' });
    });
    rows.push({ id: 'TC-SEC-001', category: 'Authorization', title: 'Verify role-based access control', preconditions: 'Prepare users for each relevant role.', steps: ['Call the protected operation as an authorized role.', 'Repeat as an unauthorized role.'], expected: 'Authorized access succeeds; unauthorized access returns 403 without exposing protected data.', priority: 'HIGH' });
    rows.push({ id: 'TC-DATA-001', category: 'Data integrity', title: 'Verify duplicate and concurrent writes', preconditions: 'Prepare two clients and the same unique resource.', steps: ['Submit two conflicting requests concurrently.', 'Inspect database and API responses.'], expected: 'Only one valid transaction commits; constraints and transaction handling prevent duplicate or overlapping state.', priority: 'HIGH' });
    rows.push({ id: 'TC-ERR-001', category: 'Exception', title: 'Verify dependency and validation errors', preconditions: 'Use malformed payload and simulate a dependency failure in the test environment.', steps: ['Submit malformed payload.', 'Trigger controlled dependency failure.', 'Inspect logs and response.'], expected: 'The API returns a consistent error envelope and does not expose secrets or stack traces.', priority: 'MEDIUM' });
    rows.push({ id: 'TC-FLOW-001', category: 'Alternate flow', title: 'Verify supported alternate workflow', preconditions: 'Prepare data for an alternate path such as cancellation, rescheduling or walk-in.', steps: ['Execute the alternate path.', 'Verify all related records and statuses.'], expected: 'The alternate path completes without violating the same business invariants.', priority: 'MEDIUM' });
    return { title: input.title, scenarios: rows, count: rows.length, generatedBy: 'GreenHub deterministic QA Workbench' };
  }

  generateTestData() {
    const bookingStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
    bookingStart.setSeconds(0, 0);
    const bookingEnd = new Date(bookingStart.getTime() + 30 * 60 * 1000);
    const bookingWindow = { start: bookingStart.toISOString(), end: bookingEnd.toISOString() };
    return {
      generatedAt: new Date().toISOString(),
      datasets: [
        { category: 'Valid', records: [
          { field: 'connectorType', value: 'CCS2', expected: 'Accept when the charger connector matches' },
          { field: 'bookingWindow', value: bookingWindow, expected: 'Accept when no overlapping reservation exists' },
          { field: 'energyKwh', value: 18.5, expected: 'Accept positive finite energy reading' },
        ] },
        { category: 'Invalid', records: [
          { field: 'connectorType', value: 'CCS1', expected: 'Reject when vehicle connector does not match charger' },
          { field: 'bookingWindow', value: { start: bookingEnd.toISOString(), end: bookingStart.toISOString() }, expected: 'Reject end before start' },
          { field: 'energyKwh', value: -2, expected: 'Reject non-positive energy' },
        ] },
        { category: 'Boundary', records: [
          { field: 'noShowWindow', value: '15 minutes', expected: 'Auto-cancel immediately after the 15-minute grace period' },
          { field: 'idleGrace', value: '10 minutes', expected: 'No idle fee within the grace period' },
          { field: 'upcomingBookings', value: 2, expected: 'Second upcoming booking can be accepted; third must be rejected' },
        ] },
        { category: 'Null / blank', records: [
          { field: 'chargerId', value: null, expected: 'Reject missing charger identifier' },
          { field: 'stationName', value: '   ', expected: 'Reject whitespace-only required value' },
          { field: 'acceptanceCriteria', value: [], expected: 'Gap analysis must flag missing criteria' },
        ] },
        { category: 'Special characters', records: [
          { field: 'stationName', value: `North Hub <script>alert('x')</script>`, expected: 'Render as text; never execute markup' },
          { field: 'registrationNo', value: `UP32-AB' OR '1'='1`, expected: 'Validate format and use parameterized queries' },
          { field: 'description', value: 'Charger #C-01: intermittent fault / 20% loss', expected: 'Preserve safe punctuation and Unicode text' },
        ] },
      ],
      notice: 'These are synthetic test vectors for the EV case study, not candidate or customer production data.',
    };
  }

  async createExecution(actorId: string, dto: CreateExecutionDto) {
    const normalized = dto.status.toUpperCase();
    if (!['PASS', 'FAIL', 'BLOCKED', 'MIXED'].includes(normalized)) throw new BadRequestException('Status must be PASS, FAIL, BLOCKED or MIXED');
    const counts = [dto.passed, dto.failed, dto.blocked];
    if (counts.some((value) => !Number.isInteger(value) || value < 0)) throw new BadRequestException('Execution counts must be non-negative integers');
    const total = dto.passed + dto.failed + dto.blocked;
    if (total === 0) throw new BadRequestException('An execution report must include at least one test result');
    if (total > 100000) throw new BadRequestException('Execution totals exceed the permitted report limit');
    if (normalized === 'PASS' && (dto.passed === 0 || dto.failed > 0 || dto.blocked > 0)) throw new BadRequestException('PASS requires at least one passed test and no failed or blocked tests');
    if (normalized === 'FAIL' && dto.failed === 0) throw new BadRequestException('FAIL requires at least one failed test');
    if (normalized === 'BLOCKED' && dto.blocked === 0) throw new BadRequestException('BLOCKED requires at least one blocked test');
    if (normalized === 'MIXED' && [dto.passed, dto.failed, dto.blocked].filter((value) => value > 0).length < 2) throw new BadRequestException('MIXED requires results in at least two outcome categories');
    if (dto.failed > 0 && !dto.errors?.trim()) throw new BadRequestException('Add error notes when one or more tests have failed');
    const evidence = dto.evidence || [];
    if (evidence.length > 20) throw new BadRequestException('An execution report can include at most 20 evidence links');
    const safeEvidence = evidence.map((item) => {
      let parsed: URL;
      try { parsed = new URL(item.url); }
      catch { throw new BadRequestException('Evidence links must be valid HTTP or HTTPS URLs'); }
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new BadRequestException('Evidence links must use HTTP or HTTPS');
      if (!['SCREENSHOT', 'TRACE', 'REPORT', 'OTHER'].includes(item.type)) throw new BadRequestException('Evidence type must be SCREENSHOT, TRACE, REPORT or OTHER');
      return { type: item.type, url: parsed.toString(), ...(item.label?.trim() ? { label: item.label.trim().slice(0, 160) } : {}) };
    });
    const { evidence: _evidence, ...executionData } = dto;
    const details = { ...(dto.details || {}), evidence: safeEvidence };
    const record = await this.prisma.qAExecution.create({ data: { ...executionData, details, status: normalized, createdById: actorId } });
    await this.audit.record({ actorId, action: 'CREATE_EXECUTION_REPORT', entity: 'QAExecution', entityId: record.id });
    return record;
  }

  executions(userId: string, role: string) {
    return this.prisma.qAExecution.findMany({ where: role === 'ADMIN' ? {} : { createdById: userId }, orderBy: { createdAt: 'desc' }, take: 200 });
  }
}
