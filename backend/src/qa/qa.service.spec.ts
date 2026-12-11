import { QaService } from './qa.service';

describe('QA Workbench', () => {
  const service = new QaService({} as any, {} as any);
  it('flags empty and ambiguous acceptance criteria', () => {
    const result = service.analyze({
      title: 'Booking', userStory: 'I want booking quickly', acceptanceCriteria: ['The booking is easy'],
      businessRules: '', constraints: '',
    });
    expect(result.summary.findings).toBeGreaterThan(0);
    expect(result.findings.some((x) => x.category === 'Ambiguity')).toBe(true);
  });

  it('flags a likely contradiction when near-identical requirement subjects have opposing outcomes', () => {
    const result = service.analyze({
      title: 'Booking overlap',
      userStory: 'As an EV owner I want to book a charger so that I can charge my vehicle',
      acceptanceCriteria: ['Overlapping bookings for the same charger are allowed', 'Overlapping bookings for the same charger are rejected'],
      businessRules: 'Only one booking can use a charger at a time.',
      constraints: 'PostgreSQL transaction required.',
    });
    expect(result.findings.some((finding) => finding.category === 'Contradiction candidate')).toBe(true);
  });

  it('generates relative test dates instead of stale hard-coded dates', () => {
    const generated = service.generateTestData();
    const booking = generated.datasets[0].records.find((record: any) => record.field === 'bookingWindow') as any;
    expect(new Date(booking.value.start).getTime()).toBeGreaterThan(Date.now());
  });

  it('generates positive, negative, boundary, validation and system-level scenarios', () => {
    const result = service.generateScenarios({ title: 'Booking', userStory: 'As an owner I want a slot so that I can charge', acceptanceCriteria: ['Overlaps are rejected'], businessRules: '', constraints: '' });
    expect(result.scenarios.some((x) => x.category === 'Positive')).toBe(true);
    expect(result.scenarios.some((x) => x.category === 'Negative')).toBe(true);
    expect(result.scenarios.some((x) => x.category === 'Boundary')).toBe(true);
    expect(result.scenarios.some((x) => x.category === 'Validation')).toBe(true);
    expect(result.scenarios.some((x) => x.category === 'Exception')).toBe(true);
    expect(result.scenarios.some((x) => x.category === 'Alternate flow')).toBe(true);
    expect(result.count).toBeGreaterThan(5);
  });

  it('persists an execution report with the authenticated creator', async () => {
    const created = { id: 'execution-1', title: 'Booking test run', status: 'PASS', createdById: 'user-1' };
    const prisma = { qAExecution: { create: jest.fn().mockResolvedValue(created) } };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const qa = new QaService(prisma as any, audit as any);
    const dto = { title: 'Booking test run', status: 'pass', passed: 10, failed: 0, blocked: 0, evidence: [{ type: 'SCREENSHOT', url: 'https://evidence.example/demo.png', label: 'Booking success screenshot' }] };
    await qa.createExecution('user-1', dto as any);
    expect(prisma.qAExecution.create).toHaveBeenCalledWith({ data: { title: dto.title, status: 'PASS', passed: dto.passed, failed: dto.failed, blocked: dto.blocked, details: { evidence: [{ type: 'SCREENSHOT', url: 'https://evidence.example/demo.png', label: 'Booking success screenshot' }] }, createdById: 'user-1' } });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ actorId: 'user-1', entity: 'QAExecution' }));
  });
  it('rejects non-HTTP evidence URLs', async () => {
    const prisma = { qAExecution: { create: jest.fn() } };
    const qa = new QaService(prisma as any, { record: jest.fn() } as any);
    await expect(qa.createExecution('user-1', {
      title: 'Unsafe evidence', status: 'PASS', passed: 1, failed: 0, blocked: 0,
      evidence: [{ type: 'SCREENSHOT', url: 'javascript:alert(1)' }],
    } as any)).rejects.toThrow('Evidence links must use HTTP or HTTPS');
    expect(prisma.qAExecution.create).not.toHaveBeenCalled();
  });


  it('rejects inconsistent PASS summaries and failed reports without error notes', async () => {
    const prisma = { qAExecution: { create: jest.fn() } };
    const qa = new QaService(prisma as any, { record: jest.fn() } as any);
    await expect(qa.createExecution('user-1', {
      title: 'Invalid pass summary', status: 'PASS', passed: 8, failed: 1, blocked: 0, errors: 'Assertion failed',
    } as any)).rejects.toThrow('PASS requires at least one passed test and no failed or blocked tests');
    await expect(qa.createExecution('user-1', {
      title: 'Missing failure details', status: 'FAIL', passed: 0, failed: 1, blocked: 0,
    } as any)).rejects.toThrow('Add error notes when one or more tests have failed');
    expect(prisma.qAExecution.create).not.toHaveBeenCalled();
  });

});
