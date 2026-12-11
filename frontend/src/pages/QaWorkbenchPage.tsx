import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, CardContent, Chip, Divider, Grid, MenuItem, Snackbar,
  Stack, Tab, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import AutoFixHighRoundedIcon from '@mui/icons-material/AutoFixHighRounded';
import ScienceRoundedIcon from '@mui/icons-material/ScienceRounded';
import DataObjectRoundedIcon from '@mui/icons-material/DataObjectRounded';
import FileDownloadRoundedIcon from '@mui/icons-material/FileDownloadRounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import BookmarkRoundedIcon from '@mui/icons-material/BookmarkRounded';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { api } from '../app/apiClient';
import { PageHeader } from '../components/PageHeader';
import { ErrorState, LoadingState } from '../components/feedback';

interface Analysis {
  title: string;
  summary: { criteriaReviewed: number; findings: number; high: number; medium: number; low: number };
  findings: Array<{ severity: string; category: string; issue: string; recommendation: string }>;
  scopeNotice: string;
}
interface Scenario {
  id: string; category: string; title: string; preconditions: string; steps: string[]; expected: string; priority: string;
}

/** Pre-populated BRD user story templates */
const BRD_TEMPLATES = [
  {
    label: 'Slot booking',
    title: 'EV Charging – Slot Booking',
    story: 'As an EV owner, I want to reserve a compatible charger so that I can plan my charging stop with confidence.',
    criteria: `Given a compatible charger is available, when I request a future time slot, then the booking is created with a unique reference.
Given an overlapping booking exists, when I request the same charger and time range, then the API rejects the request without creating a second booking.
Given my vehicle connector does not match the charger, when I submit the booking, then the request is rejected with a clear compatibility error.
Given I already have 2 upcoming confirmed bookings, when I try to book a third, then the request is rejected with a limit exceeded error.`,
    rules: 'A charger can have only one active booking for a time range. Connector types must match. An owner can hold at most two upcoming bookings.',
    constraints: 'Authenticated API; PostgreSQL serializable transaction; GiST exclusion constraint; status reflected within 3 seconds.',
  },
  {
    label: 'No-show cancellation',
    title: 'EV Charging – No-show Auto-cancellation',
    story: 'As a station operator, I want no-show bookings to be automatically cancelled after 15 minutes so that chargers are not blocked indefinitely.',
    criteria: `Given a confirmed booking whose slot start has passed, when 15 minutes elapse without a session start, then the booking status is updated to NO_SHOW.
Given a no-show event fires, when the charger is RESERVED, then its status reverts to AVAILABLE.
Given a no-show notification is raised, when the EV owner has an active session, then the booking is NOT cancelled.`,
    rules: 'No-show job is enqueued at booking creation via BullMQ delayed queue. Auto-cancellation only fires if booking status is still CONFIRMED.',
    constraints: 'BullMQ delayed jobs; Redis 7; job idempotency required.',
  },
  {
    label: 'Session lifecycle',
    title: 'EV Charging – Charging Session Lifecycle',
    story: 'As a station operator, I want to start, stop and disconnect a charging session so that session energy and billing are accurately recorded.',
    criteria: `Given a confirmed booking exists, when the operator calls start session, then session begins and charger moves to CHARGING.
Given a session is in progress, when the operator calls stop, then energy is computed and charger moves to RESERVED.
Given a session is stopped, when the EV is disconnected, then the charger moves to AVAILABLE and an invoice is generated.
Given 10 minutes elapse after session stop without disconnect, when idle fee applies, then per-minute idle charges accumulate.`,
    rules: 'Walk-in sessions are blocked if an upcoming booking exists for that charger. Peak/off-peak rate prorated by session duration.',
    constraints: 'Serializable transaction; charger FOR UPDATE lock; idle fee timer via BullMQ.',
  },
  {
    label: 'Fault reporting',
    title: 'EV Charging – Fault Ticket Lifecycle',
    story: 'As any user, I want to report charger faults so that maintenance teams can be dispatched and chargers restored to service.',
    criteria: `Given a charger is functional, when a fault is reported, then a maintenance ticket is created and the charger is set to FAULTY.
Given a ticket is OPEN, when a technician is assigned, then the status transitions to IN_PROGRESS.
Given a ticket is IN_PROGRESS, when the technician resolves it, then status becomes RESOLVED and charger returns to AVAILABLE.
Given a resolved ticket, when no other blocking condition exists, then the charger accepts new bookings.`,
    rules: 'Only ADMIN and OPERATIONS_MANAGER may assign technicians. Charger reactivation is blocked while any OPEN or IN_PROGRESS ticket exists.',
    constraints: 'Role-based access; audit log created on each status transition.',
  },
  {
    label: 'Mock payment',
    title: 'EV Charging – Invoice Mock Payment',
    story: 'As an EV owner, I want to pay my invoice so that my account remains in good standing.',
    criteria: `Given an UNPAID invoice exists, when the owner triggers mock payment, then the invoice status changes to PAID.
Given a PAID invoice, when the owner tries to pay again, then the request is rejected.
Given payment is recorded, when the booking is queried, then the session invoice is reflected as PAID.`,
    rules: 'Mock payment only; no real payment gateway. Invoice amount = energy charges + idle fee. Currency: INR.',
    constraints: 'Invoice is immutable after PAID status; tariff snapshot preserved on invoice.',
  },
];

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function copyText(text: string) {
  void navigator.clipboard.writeText(text);
}

export function QaWorkbenchPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState(0);
  const [title, setTitle] = useState(BRD_TEMPLATES[0].title);
  const [story, setStory] = useState(BRD_TEMPLATES[0].story);
  const [criteriaText, setCriteriaText] = useState(BRD_TEMPLATES[0].criteria);
  const [businessRules, setBusinessRules] = useState(BRD_TEMPLATES[0].rules);
  const [constraints, setConstraints] = useState(BRD_TEMPLATES[0].constraints);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [testData, setTestData] = useState<any>(null);
  const [execution, setExecution] = useState({ passed: '0', failed: '0', blocked: '0', errors: '', screenshotUrl: '', traceUrl: '', status: 'MIXED' });
  const [notice, setNotice] = useState('');
  const [copiedToast, setCopiedToast] = useState(false);

  const executions = useQuery({
    queryKey: ['qa-executions'],
    queryFn: async () => (await api.get('/qa/executions')).data,
  });

  const input = useMemo(() => ({
    title, userStory: story,
    acceptanceCriteria: criteriaText.split('\n').map((x) => x.trim()).filter(Boolean),
    businessRules, constraints,
  }), [title, story, criteriaText, businessRules, constraints]);

  const analyze = useMutation({ mutationFn: async () => (await api.post<Analysis>('/qa/analyze', input)).data, onSuccess: setAnalysis });
  const generateScenarios = useMutation({ mutationFn: async () => (await api.post('/qa/scenarios', input)).data, onSuccess: (data) => setScenarios(data.scenarios) });
  const generateData = useMutation({ mutationFn: async () => (await api.get('/qa/test-data')).data, onSuccess: setTestData });
  const saveExecution = useMutation({
    mutationFn: () => api.post('/qa/executions', {
      title, status: execution.status,
      passed: Number(execution.passed), failed: Number(execution.failed), blocked: Number(execution.blocked),
      errors: execution.errors,
      details: { analysis, scenarioCount: scenarios.length, testDataGenerated: Boolean(testData) },
      evidence: [
        ...(execution.screenshotUrl.trim() ? [{ type: 'SCREENSHOT', url: execution.screenshotUrl.trim(), label: 'Execution screenshot' }] : []),
        ...(execution.traceUrl.trim() ? [{ type: 'TRACE', url: execution.traceUrl.trim(), label: 'Execution trace' }] : []),
      ],
    }),
    onSuccess: () => { setNotice('Execution report saved to the QA history.'); void qc.invalidateQueries({ queryKey: ['qa-executions'] }); },
  });

  function loadTemplate(tpl: typeof BRD_TEMPLATES[0]) {
    setTitle(tpl.title); setStory(tpl.story); setCriteriaText(tpl.criteria);
    setBusinessRules(tpl.rules); setConstraints(tpl.constraints);
    setAnalysis(null); setScenarios([]); setTestData(null);
  }

  const isBusy = analyze.isPending || generateScenarios.isPending || generateData.isPending;
  const hasOutputs = Boolean(analysis || scenarios.length || testData);

  const scenarioColumns: GridColDef[] = [
    { field: 'id', headerName: 'ID', width: 115 },
    { field: 'category', headerName: 'Category', width: 130 },
    { field: 'title', headerName: 'Scenario', flex: 1, minWidth: 230 },
    { field: 'priority', headerName: 'Priority', width: 95, renderCell: ({ value }) => (
      <Chip size="small" label={value} color={value === 'HIGH' ? 'error' : value === 'MEDIUM' ? 'warning' : 'default'} sx={{ fontWeight: 800 }} />
    ) },
    { field: 'expected', headerName: 'Expected result', flex: 1.2, minWidth: 240 },
  ];

  if (executions.isLoading) return <LoadingState />;

  return (
    <>
      <PageHeader
        eyebrow="SECTION 12 · QUALITY ENGINEERING"
        title="QA Workbench"
        description="Enter user stories, inspect requirement gaps, generate test scenarios and data, record execution results and export artifacts."
      />

      <Alert severity="info" sx={{ mb: 2 }}>
        This deterministic, rule-based workbench covers Section 12 of the BRD. It does not call an external LLM or transmit project data to any third party.
      </Alert>
      {notice && <Alert severity="success" onClose={() => setNotice('')} sx={{ mb: 2 }}>{notice}</Alert>}
      {(analyze.isError || generateScenarios.isError || generateData.isError || saveExecution.isError || executions.isError) && (
        <ErrorState error={analyze.error || generateScenarios.error || generateData.error || saveExecution.error || executions.error} />
      )}

      {/* BRD template quick-load */}
      <Card sx={{ mb: 2.5 }}>
        <CardContent sx={{ p: 2.2 }}>
          <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap" gap={1}>
            <Stack direction="row" alignItems="center" spacing={.8}>
              <BookmarkRoundedIcon sx={{ color: '#176B4F', fontSize: 18 }} />
              <Typography variant="body2" fontWeight={800}>BRD user story templates:</Typography>
            </Stack>
            {BRD_TEMPLATES.map((tpl) => (
              <Chip
                key={tpl.label} label={tpl.label} size="small" variant="outlined"
                onClick={() => loadTemplate(tpl)}
                sx={{ fontWeight: 700, cursor: 'pointer', borderColor: title === tpl.title ? '#176B4F' : undefined, color: title === tpl.title ? '#176B4F' : undefined }}
              />
            ))}
          </Stack>
        </CardContent>
      </Card>

      {/* Requirement input */}
      <Card sx={{ mb: 2.5 }}>
        <CardContent sx={{ p: 2.7 }}>
          <Typography variant="h6" fontWeight={900}>Requirement input</Typography>
          <Typography color="text.secondary" variant="body2" sx={{ mb: 2 }}>
            Paste a user story and acceptance criteria. Each acceptance criterion should be on a separate line.
          </Typography>
          <Stack spacing={1.5}>
            <TextField label="Feature / user story title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <TextField label="User story" multiline minRows={2} value={story} onChange={(e) => setStory(e.target.value)} />
            <TextField label="Acceptance criteria (one per line)" multiline minRows={4} value={criteriaText} onChange={(e) => setCriteriaText(e.target.value)} />
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField label="Business rules" multiline minRows={3} value={businessRules} onChange={(e) => setBusinessRules(e.target.value)} />
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField label="Constraints" multiline minRows={3} value={constraints} onChange={(e) => setConstraints(e.target.value)} />
              </Grid>
            </Grid>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} flexWrap="wrap">
              <Button variant="contained" startIcon={<AutoFixHighRoundedIcon />} onClick={() => analyze.mutate()} disabled={isBusy || !title.trim() || !story.trim()}>
                Analyze gaps
              </Button>
              <Button variant="outlined" startIcon={<ScienceRoundedIcon />} onClick={() => generateScenarios.mutate()} disabled={isBusy || !criteriaText.trim()}>
                Generate test scenarios
              </Button>
              <Button variant="outlined" startIcon={<DataObjectRoundedIcon />} onClick={() => generateData.mutate()} disabled={isBusy}>
                Generate test data
              </Button>
              <Box sx={{ flex: 1 }} />
              <Button
                variant="text" startIcon={<FileDownloadRoundedIcon />}
                onClick={() => downloadJson('greenhub-qa-artifacts.json', { input, analysis, scenarios, testData })}
                disabled={!hasOutputs}
              >
                Export artifacts
              </Button>
              <Button
                component="a" href="/greenhub-source.zip"
                download="Green_Mobility_Charge_Hub_Source.zip"
                variant="outlined" startIcon={<FileDownloadRoundedIcon />}
              >
                Download source code
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {/* Output tabs */}
      <Card sx={{ mb: 2.5 }}>
        <Box sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable">
            <Tab label={`Gap analysis${analysis ? ` (${analysis.summary.findings})` : ''}`} />
            <Tab label={`Test scenarios (${scenarios.length})`} />
            <Tab label="Test data" />
            <Tab label="Execution report" />
            <Tab label="History" />
          </Tabs>
        </Box>

        {/* Gap analysis */}
        {tab === 0 && (
          <CardContent sx={{ p: 2.5 }}>
            {!analysis ? (
              <Typography color="text.secondary">
                Run requirement gap analysis to inspect the input for missing personas, vague terms, non-testable outcomes and missing negative paths.
              </Typography>
            ) : (
              <>
                <Grid container spacing={1.5} sx={{ mb: 2 }}>
                  {[
                    ['Criteria reviewed', analysis.summary.criteriaReviewed],
                    ['Total findings', analysis.summary.findings],
                    ['High', analysis.summary.high],
                    ['Medium', analysis.summary.medium],
                    ['Low', analysis.summary.low],
                  ].map(([label, value]) => (
                    <Grid size={{ xs: 6, md: 2.4 }} key={String(label)}>
                      <Box sx={{ p: 1.5, bgcolor: '#F6F9F7', borderRadius: 2 }}>
                        <Typography variant="caption" color="text.secondary">{label}</Typography>
                        <Typography variant="h5" fontWeight={900}>{value}</Typography>
                      </Box>
                    </Grid>
                  ))}
                </Grid>
                <Stack spacing={1}>
                  {analysis.findings.map((finding, i) => (
                    <Box key={i} sx={{ border: '1px solid #E7EEEA', borderRadius: 2, p: 1.7 }}>
                      <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Chip size="small" color={finding.severity === 'HIGH' ? 'error' : finding.severity === 'MEDIUM' ? 'warning' : 'default'} label={finding.severity} sx={{ fontWeight: 800 }} />
                          <Typography fontWeight={900}>{finding.category}</Typography>
                        </Stack>
                        <Tooltip title="Copy finding">
                          <IconBtn onClick={() => { copyText(`${finding.category}: ${finding.issue}\nRecommendation: ${finding.recommendation}`); setCopiedToast(true); }} />
                        </Tooltip>
                      </Stack>
                      <Typography variant="body2" sx={{ mt: 1 }}>{finding.issue}</Typography>
                      <Typography variant="caption" color="text.secondary">Recommendation: {finding.recommendation}</Typography>
                    </Box>
                  ))}
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>{analysis.scopeNotice}</Typography>
              </>
            )}
          </CardContent>
        )}

        {/* Test scenarios */}
        {tab === 1 && (
          <CardContent sx={{ p: 2.5 }}>
            {scenarios.length ? (
              <>
                <Box sx={{ height: 470 }}>
                  <DataGrid
                    rows={scenarios} columns={scenarioColumns}
                    getRowId={(row) => row.id}
                    pageSizeOptions={[10, 25, 50]}
                    initialState={{ pagination: { paginationModel: { pageSize: 10, page: 0 } } }}
                    sx={{ border: 0, '& .MuiDataGrid-columnHeaders': { bgcolor: '#F6F9F7' } }}
                  />
                </Box>
                <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                  <Button startIcon={<FileDownloadRoundedIcon />} onClick={() => downloadJson('greenhub-test-scenarios.json', scenarios)}>
                    Export scenarios
                  </Button>
                  <Button startIcon={<ContentCopyRoundedIcon />} onClick={() => { copyText(JSON.stringify(scenarios, null, 2)); setCopiedToast(true); }}>
                    Copy JSON
                  </Button>
                </Stack>
              </>
            ) : (
              <Typography color="text.secondary">
                Generate scenarios to see positive, negative, boundary, validation, authorization, integrity, exception and alternate-flow coverage.
              </Typography>
            )}
          </CardContent>
        )}

        {/* Test data */}
        {tab === 2 && (
          <CardContent sx={{ p: 2.5 }}>
            {testData ? (
              <Stack spacing={2}>
                {testData.datasets.map((dataset: any) => (
                  <Box key={dataset.category}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                      <Typography fontWeight={900}>{dataset.category}</Typography>
                      <Tooltip title="Copy dataset JSON">
                        <Button
                          size="small" startIcon={<ContentCopyRoundedIcon />}
                          onClick={() => { copyText(JSON.stringify(dataset.records, null, 2)); setCopiedToast(true); }}
                        >
                          Copy
                        </Button>
                      </Tooltip>
                    </Stack>
                    {dataset.records.map((record: any, i: number) => (
                      <Box key={i} sx={{ p: 1.4, bgcolor: '#F7FAF8', borderRadius: 2, mb: .7, position: 'relative' }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography variant="body2" fontWeight={800}>{record.field}</Typography>
                            <Typography variant="caption" sx={{ fontFamily: 'monospace', display: 'block', whiteSpace: 'pre-wrap', mt: .3 }}>
                              {JSON.stringify(record.value)}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">{record.expected}</Typography>
                          </Box>
                          <Tooltip title="Copy value">
                            <Button
                              size="small" sx={{ minWidth: 32, px: .5, flexShrink: 0 }}
                              onClick={() => { copyText(JSON.stringify(record.value)); setCopiedToast(true); }}
                            >
                              <ContentCopyRoundedIcon sx={{ fontSize: 15 }} />
                            </Button>
                          </Tooltip>
                        </Stack>
                      </Box>
                    ))}
                  </Box>
                ))}
                <Typography variant="caption" color="text.secondary">{testData.notice}</Typography>
              </Stack>
            ) : (
              <Typography color="text.secondary">
                Generate synthetic valid, invalid, boundary, null/blank and special-character test vectors.
              </Typography>
            )}
          </CardContent>
        )}

        {/* Execution report */}
        {tab === 3 && (
          <CardContent sx={{ p: 2.5 }}>
            <Typography fontWeight={900} sx={{ mb: 1 }}>Record an execution report</Typography>
            <Typography color="text.secondary" variant="body2" sx={{ mb: 2 }}>
              Enter observed test outcomes. The report is stored with the current requirement artifacts summary.
            </Typography>
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, md: 3 }}>
                <TextField select label="Overall status" value={execution.status} onChange={(e) => setExecution({ ...execution, status: e.target.value })}>
                  <MenuItem value="PASS">Pass</MenuItem>
                  <MenuItem value="FAIL">Fail</MenuItem>
                  <MenuItem value="MIXED">Mixed</MenuItem>
                  <MenuItem value="BLOCKED">Blocked</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 4, md: 2 }}>
                <TextField label="Passed" type="number" value={execution.passed} onChange={(e) => setExecution({ ...execution, passed: e.target.value })} />
              </Grid>
              <Grid size={{ xs: 4, md: 2 }}>
                <TextField label="Failed" type="number" value={execution.failed} onChange={(e) => setExecution({ ...execution, failed: e.target.value })} />
              </Grid>
              <Grid size={{ xs: 4, md: 2 }}>
                <TextField label="Blocked" type="number" value={execution.blocked} onChange={(e) => setExecution({ ...execution, blocked: e.target.value })} />
              </Grid>
              <Grid size={{ xs: 12 }}>
                <TextField label="Errors / execution notes" multiline minRows={3} value={execution.errors} onChange={(e) => setExecution({ ...execution, errors: e.target.value })} />
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField label="Screenshot evidence URL" placeholder="https://.../screenshot.png" value={execution.screenshotUrl} onChange={(e) => setExecution({ ...execution, screenshotUrl: e.target.value })} helperText="Optional HTTP/HTTPS link" />
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField label="Playwright trace / report URL" placeholder="https://.../trace.zip" value={execution.traceUrl} onChange={(e) => setExecution({ ...execution, traceUrl: e.target.value })} helperText="Optional HTTP/HTTPS link" />
              </Grid>
            </Grid>
            <Button variant="contained" sx={{ mt: 2 }} startIcon={<FactCheckRoundedIcon />} onClick={() => saveExecution.mutate()} disabled={saveExecution.isPending}>
              {saveExecution.isPending ? 'Saving…' : 'Save execution report'}
            </Button>
          </CardContent>
        )}

        {/* History */}
        {tab === 4 && (
          <CardContent sx={{ p: 2.5 }}>
            {executions.data?.length ? (
              <Stack spacing={1}>
                {executions.data.map((item: any) => (
                  <Box key={item.id} sx={{ p: 1.5, border: '1px solid #E7EEEA', borderRadius: 2 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Typography fontWeight={900}>{item.title}</Typography>
                      <Chip
                        size="small" label={item.status} sx={{ fontWeight: 800 }}
                        color={item.status === 'PASS' ? 'success' : item.status === 'FAIL' ? 'error' : 'warning'}
                      />
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      {new Date(item.createdAt).toLocaleString('en-IN')} · Passed {item.passed} · Failed {item.failed} · Blocked {item.blocked}
                    </Typography>
                    {item.errors && <Typography variant="body2" sx={{ mt: .5 }}>{item.errors}</Typography>}
                    {Array.isArray(item.details?.evidence) && item.details.evidence.map((evidence: any, index: number) => (
                      <Typography key={index} variant="caption" sx={{ display: 'block', mt: .5 }}>
                        <a href={evidence.url} target="_blank" rel="noreferrer">
                          Open {String(evidence.type || 'evidence').toLowerCase()} evidence{evidence.label ? ` · ${evidence.label}` : ''}
                        </a>
                      </Typography>
                    ))}
                  </Box>
                ))}
              </Stack>
            ) : (
              <Typography color="text.secondary">No execution reports have been recorded.</Typography>
            )}
          </CardContent>
        )}
      </Card>

      {/* Copy toast */}
      <Snackbar open={copiedToast} onClose={() => setCopiedToast(false)} autoHideDuration={2500} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="success" onClose={() => setCopiedToast(false)}>Copied to clipboard</Alert>
      </Snackbar>
    </>
  );
}

/** Tiny inline icon-button to avoid importing all MUI IconButton API repeatedly */
function IconBtn({ onClick }: { onClick: () => void }) {
  return (
    <Box
      component="button" onClick={onClick}
      sx={{ border: 0, bgcolor: 'transparent', cursor: 'pointer', display: 'grid', placeItems: 'center', p: .5, borderRadius: 1, '&:hover': { bgcolor: '#F0F5F2' } }}
    >
      <ContentCopyRoundedIcon sx={{ fontSize: 15, color: '#829087' }} />
    </Box>
  );
}
