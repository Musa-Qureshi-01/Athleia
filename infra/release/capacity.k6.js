import http from 'k6/http';
import exec from 'k6/execution';
import { SharedArray } from 'k6/data';
import { Counter, Rate, Trend } from 'k6/metrics';

const profiles = {
  baseline: [{ duration: '30s', target: 3 }],
  average: [{ duration: '30s', target: 20 }],
  peak: [{ duration: '30s', target: 40 }],
  step60: [{ duration: '30s', target: 60 }],
  step100: [{ duration: '30s', target: 100 }],
  probe: [{ duration: '15s', target: 10 }],
  stress: [{ duration: '20s', target: 40 }, { duration: '25s', target: 80 }, { duration: '10s', target: 20 }],
  spike: [{ duration: '12s', target: 20 }, { duration: '2s', target: 100 }, { duration: '12s', target: 100 }, { duration: '3s', target: 20 }],
  soak: [{ duration: __ENV.AXIOS_SOAK_DURATION || '3m', target: 20 }],
};
const profile = __ENV.AXIOS_CAPACITY_PROFILE;
const origin = __ENV.AXIOS_LOAD_ORIGIN;
const stages = profiles[profile];
if (!origin || !stages) throw new Error('Supply an authorized staging origin and a known load profile');
if (['step60', 'step100'].includes(profile) && origin !== 'http://edge:8080') {
  throw new Error('The progressive ceiling profiles require the disposable local fixture');
}
if (origin !== 'http://edge:8080' &&
    (!/^https:\/\//.test(origin) || __ENV.AXIOS_LOAD_APPROVED_ORIGIN !== origin)) {
  throw new Error('Set the exact approved HTTPS origin before using a remote staging environment');
}
const actors = new SharedArray('capacity identities', () => JSON.parse(open(__ENV.AXIOS_CAPACITY_ACTORS || '/fixtures/actors.json')));
if (actors.length < 20 || !actors.some(a => a.owner) || !actors.some(a => a.realm === 'evaluation')) {
  throw new Error('Supply a pool of organizational and personal staging identities');
}
const operators = actors.filter(actor => actor.owner);
const localGraphDegradation = origin === 'http://edge:8080' && __ENV.AXIOS_GRAPH_DEGRADATION === '1';

const metrics = {
  invalid: new Rate('axios_unexpected'),
  throttled: new Rate('axios_admission_denied'),
  unavailable: new Rate('axios_dependency_unavailable'),
  voiceCleanupFailure: new Rate('axios_voice_cleanup_failure'),
  request: new Trend('axios_operation_ms', true),
  outcomes: new Counter('axios_capacity_outcomes'),
};
const operations = ['search', 'chat', 'upload', 'graph', 'integrations', 'issue_list', 'issue_create', 'notifications', 'voice', 'isolation'];
const probeOperation = __ENV.AXIOS_CAPACITY_OPERATION;
if (probeOperation && (origin !== 'http://edge:8080' || profile !== 'probe' || !operations.includes(probeOperation))) {
  throw new Error('Single-operation runs are available only for the local diagnostic profile');
}
const latencyBudgets = { search: 1500, chat: 5000, upload: 1000, graph: 1500 };
const diagnosticProfile = ['stress', 'spike'].includes(profile);
const preAllocatedVUs = Number(__ENV.AXIOS_CAPACITY_PREALLOCATED_VUS || 50);
if (!Number.isInteger(preAllocatedVUs) || preAllocatedVUs < 50 || preAllocatedVUs > 200 ||
    (preAllocatedVUs !== 50 && origin !== 'http://edge:8080')) {
  throw new Error('Set a diagnostic local VU allocation between 50 and 200');
}
const thresholds = Object.fromEntries((probeOperation ? [probeOperation] : operations).map(op => [
  `axios_operation_ms{operation:${op}}`, [diagnosticProfile ? 'p(99)<12000' : `p(95)<${latencyBudgets[op] || 500}`],
]));
thresholds.axios_unexpected = ['rate<0.01'];
if (!diagnosticProfile) {
  thresholds.axios_admission_denied = ['rate<0.01'];
  thresholds.dropped_iterations = ['count==0'];
}
if (!localGraphDegradation) thresholds.axios_dependency_unavailable = ['rate==0'];
if (__ENV.AXIOS_CAPACITY_RTC === '1') thresholds.axios_voice_cleanup_failure = ['rate==0'];

export const options = {
  summaryTrendStats: ['count', 'avg', 'p(50)', 'p(95)', 'p(99)', 'max'],
  systemTags: ['status', 'method', 'scenario', 'expected_response'],
  scenarios: { mix: { executor: 'ramping-arrival-rate', startRate: stages[0].target,
    timeUnit: '1s', stages, preAllocatedVUs, maxVUs: 200, gracefulStop: '20s' } },
  thresholds,
};

function requestKey() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => {
    const nibble = (Math.random() * 16) | 0;
    return (ch === 'x' ? nibble : (nibble & 3) | 8).toString(16);
  });
}

const denialReasons = {
  'Rate limit reached': 'rate_limit',
  'Query allowance exhausted': 'query_quota',
  'Tenant ingestion queue is full': 'ingestion_queue',
  'Upload capacity reached': 'upload_slots',
  'Workspace inference capacity reached': 'inference_slots',
  'Search capacity reached': 'search_slots',
  'Foundation database unavailable': 'database_unavailable',
  'Rate limiter unavailable': 'redis_unavailable',
  'Search timed out': 'search_deadline',
};

function record(response, valid, tags, allowUnavailable = false) {
  const denial = response.status === 429 || (response.status === 503 && !!response.headers['Retry-After']);
  const unavailable = allowUnavailable && response.status === 503;
  const reason = valid ? 'accepted' : unavailable ? 'graph_unavailable'
    : response.error_code === 1050 ? 'client_timeout' : response.status === 0 ? 'transport_error'
      : (denialReasons[jsonField(response, 'detail')] || (denial ? 'other_admission' : 'assertion_or_service'));
  metrics.outcomes.add(1, { ...tags, code: String(response.status), outcome: reason });
  metrics.throttled.add(denial, tags);
  metrics.unavailable.add(unavailable, tags);
  metrics.invalid.add(!valid && !denial && !unavailable, tags);
  metrics.request.add(response.timings.duration, tags);
}

function jsonField(response, key) {
  try {
    return response.json(key);
  } catch {
    return undefined;
  }
}

export default function () {
  const index = exec.scenario.iterationInTest;
  let actor = actors[index % actors.length];
  // Keep the same operation mix across fixture runs without coupling it to tenant order.
  const roll = (Math.imul(index ^ (index >>> 4), 0x9e3779b1) >>> 0) / 4294967296 * 100;
  const operation = probeOperation || (roll < 40 ? 'search' : roll < 50 ? 'chat' : roll < 54 ? 'upload'
    : roll < 60 ? 'graph' : roll < 65 ? 'integrations' : roll < 74 ? 'issue_list'
      : roll < 79 ? 'issue_create' : roll < 94 ? 'notifications' : roll < 98 ? 'voice' : 'isolation');
  if (operation === 'integrations') actor = operators[index % operators.length];
  const tags = { operation, realm: actor.realm };
  const headers = { Authorization: `Bearer ${actor.token}`, 'X-Axios-Realm': actor.realm,
    'Content-Type': 'application/json', 'Idempotency-Key': requestKey() };
  const options = { headers, tags, redirects: 0, timeout: '12s' };
  const path = `${origin}/api/v1`;
  const get = endpoint => http.get(`${path}${endpoint}`, options);
  const post = (endpoint, body) => http.post(`${path}${endpoint}`, JSON.stringify(body), options);
  let response;
  let valid;
  switch (operation) {
    case 'search':
      response = post('/retrieve/search', { query: 'Pump P-101 inspection', search_type: 'HYBRID', top_k: 5 });
      valid = response.status === 200 && jsonField(response, 'data.results')?.some(hit => hit.document_id === actor.document) === true;
      break;
    case 'chat':
      response = post('/assistant/chat', { message: 'When do I inspect Pump P-101?' });
      valid = response.status === 200 && jsonField(response, 'citations')?.length > 0;
      break;
    case 'upload': {
      delete headers['Content-Type'];
      const bytes = `Capacity fixture revision ${headers['Idempotency-Key']}`;
      response = http.post(`${path}/ingest/documents/upload`, { file: http.file(bytes, 'capacity.txt', 'text/plain') }, options);
      valid = response.status === 202;
      break;
    }
    case 'graph':
      response = get(`/ingest/graph?document_id=${actor.document}&depth=2`);
      valid = response.status === 200;
      break;
    case 'integrations':
      response = get('/integrations/connections');
      valid = response.status === 200;
      break;
    case 'issue_list':
      response = get('/issues?limit=10');
      valid = response.status === 200;
      break;
    case 'issue_create':
      response = post('/issues', { title: 'Disposable capacity ticket', request_key: headers['Idempotency-Key'], private: true });
      valid = response.status === 201;
      break;
    case 'notifications':
      response = get('/notifications?limit=10');
      valid = response.status === 200;
      break;
    case 'voice':
      if (__ENV.AXIOS_CAPACITY_RTC === '1') {
        response = post('/voice/rtc', {});
        const room = jsonField(response, 'room_id');
        valid = response.status === 200 && typeof room === 'string' && /^[a-f0-9-]{36}$/i.test(room);
        if (valid) {
          const closed = http.del(`${path}/voice/rtc/${room}`, null, options);
          metrics.voiceCleanupFailure.add(closed.status !== 204);
        }
      } else {
        response = get('/voice/rtc/status');
        valid = response.status === 200 && typeof jsonField(response, 'available') === 'boolean';
      }
      break;
    case 'isolation': {
      const foreign = actors.find(other => other.tenant !== actor.tenant);
      response = get(`/ingest/documents/${foreign.document}`);
      valid = response.status === 404;
      break;
    }
  }
  record(response, valid, tags, operation === 'graph' && localGraphDegradation);
}
