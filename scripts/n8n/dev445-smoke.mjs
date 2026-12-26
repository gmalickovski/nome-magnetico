// Offline routing component. Receipts must come from the trusted deploy log,
// never from a webhook body or an issue tag.
const message = 'Sentry smoke test — Nome Magnético (server)';
const eventId = /^[a-f0-9]{32}$/;

function confirmed(event, receipts) {
  const release = typeof event?.release === 'string' ? event.release : event?.release?.version;
  if (!event || typeof event.eventID !== 'string' || !eventId.test(event.eventID) ||
      typeof release !== 'string' || !release || !Array.isArray(event.tags) ||
      !Array.isArray(event.entries)) return false;
  const tags = new Map();
  for (const tag of event.tags) {
    if (!tag || typeof tag.key !== 'string' || typeof tag.value !== 'string' || tags.has(tag.key)) return false;
    tags.set(tag.key, tag.value);
  }
  if ((event.level != null && event.level !== 'error') ||
      (tags.has('level') && tags.get('level') !== 'error')) return false;
  if (tags.get('smoke') !== 'server' || tags.has('fluxo') ||
      tags.get('environment') !== 'production' || event.title !== 'Error: ' + message) return false;
  // Sentry can carry HTTP status in response context even without a status tag.
  const response = event.contexts?.response;
  if (response && !/^2\d\d$/.test(String(response.status_code))) return false;
  for (const [key, value] of tags) {
    if (/status/i.test(key) && !/^2\d\d$/.test(value)) return false;
  }
  const exceptions = event.entries.filter(entry => entry?.type === 'exception');
  const values = exceptions[0]?.data?.values;
  if (exceptions.length !== 1 || !Array.isArray(values) || values.length !== 1 ||
      values[0]?.type !== 'Error' || values[0]?.value !== message) return false;
  return receipts.some(r => r?.project === 'nome-magnetico' &&
    r.release === release && r.eventId === event.eventID);
}

// The caller first applies the existing authentication and incident rules.
// Read complete event detail through the project-scoped Sentry API.
// On lookup failure or incomplete pagination, preserve the original route.
export function routeIncident({ source, project, authenticated, issue, events, receipts, complete }) {
  if (project !== 'nome-magnetico' || authenticated !== true ||
      !Array.isArray(receipts) || !Array.isArray(events) || events.length === 0 ||
      events.some(event => !confirmed(event, receipts))) return 'alert';
  if (source === 'webhook' && events.length === 1) return 'smoke';
  if (source === 'poll' && complete === true && issue &&
      events.every(event => typeof issue.id === 'string' && !!issue.id && event.groupID === issue.id) &&
      String(events.length) === String(issue.count) &&
      new Set(events.map(e => e.eventID)).size === events.length) return 'smoke';
  return 'alert';
}

// Adapters get their project from workflow configuration. listIssueEvents
// must fetch all pages for that issue or return complete=false.
export async function classifyCandidate(candidate, { getEvent, listIssueEvents, getReceipts }) {
  try {
    const { project, source, authenticated, issue } = candidate;
    if (!authenticated || project !== 'nome-magnetico') return 'alert';
    let ids, complete = false;
    if (source === 'webhook') {
      ids = [candidate.eventID];
    } else if (source === 'poll' && /^\d+$/.test(issue?.id)) {
      ({ ids, complete } = await listIssueEvents(project, issue.id));
    } else return 'alert';
    if (!Array.isArray(ids) || !ids.length || ids.length > 20 ||
        ids.some(id => typeof id !== 'string' || !eventId.test(id))) return 'alert';
    const events = await Promise.all(ids.map(id => getEvent(project, id)));
    if (events.some((event, index) => event?.eventID !== ids[index])) return 'alert';
    const receipts = await getReceipts(project, ids, events);
    return routeIncident({ source, project, authenticated, issue, events, receipts, complete });
  } catch {
    return 'alert';
  }
}

// Insert after the existing authentication and "Acionar?" decision. alarm
// is the classified node output; webhook/issue are the ORIGINAL input items,
// because both normalizers discard fields required for correlation.
export async function routeWorkflowItem({ source, project, alarm, webhook, issue }, reads) {
  if (alarm?.ok !== true || alarm.acionar !== true) return null;
  const raw = webhook?.body?.data?.event;
  const candidate = { source, project, authenticated: true, issue, eventID: raw?.event_id };
  if (source === 'webhook') {
    if (webhook?.resource !== 'event_alert' || !/^\d+$/.test(raw?.issue_id)) return alarm;
    // The event detail must also belong to the issue that triggered the alert.
    const reader = reads;
    const getEvent = async (scope, id) => {
      const detail = await reader.getEvent(scope, id);
      return detail?.groupID === String(raw.issue_id) ? detail : null;
    };
    reads = { ...reads, getEvent };
  }
  return await classifyCandidate(candidate, reads) === 'smoke' ? null : alarm;
}
