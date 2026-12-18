// Protótipo DEV-453. Recebe apenas o corpo já autenticado pelo transportador.
// Não verifica SNS, não expõe webhook, não faz I/O e não grava dados de e-mail.
import { createHmac } from 'node:crypto';

const scopePattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const sesId = /^[0-9a-f]{16}-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}-[0-9a-f]{6}$/;
const brevoId = /^[a-z0-9._+-]+@[a-z0-9.-]+$/i;
const isoUtc = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?Z$/;
const knownBrevo = new Map([
  ['delivered','delivered'],
  ['deferred','deferred'],
  ['hard_bounce','hard_bounce'],
  ['soft_bounce','soft_failure'],
  ['blocked','blocked'],
]);

function isoTime(raw) {
  if (typeof raw !== 'string') return null;
  const match = isoUtc.exec(raw);
  if (!match) return null;
  const canonical = match[1]+'.'+(match[2]??'').padEnd(3,'0')+'Z';
  const time = new Date(canonical);
  return Number.isFinite(time.getTime()) && time.toISOString()===canonical ? canonical : null;
}

function unixSeconds(raw) {
  // ts_event é explicitamente em segundos. Não inferir unidade de ts_epoch ou timezone de date.
  return Number.isSafeInteger(raw) && raw>=946684800 && raw<4102444800
    ? new Date(raw*1000).toISOString() : null;
}

function keyFor(config, source) {
  const {provider,scope,secret}=config??{};
  if (!scopePattern.test(scope??'') || !Buffer.isBuffer(secret) || secret.length<32) return null;
  if (typeof source!=='string' || source.length>255) return null;
  const msg = provider==='brevo' && source.startsWith('<') && source.endsWith('>')
    ? source.slice(1,-1) : source;
  if (!(provider==='ses' ? sesId : provider==='brevo' ? brevoId : /^$/).test(msg) || !msg) return null;
  return createHmac('sha256',secret)
    .update(JSON.stringify(['nm:delivery:v1',provider,scope,msg])).digest('hex');
}

function fact(config, rawId, kind, at) {
  if (!kind || !at) return null;
  const key=keyFor(config,rawId);
  return key ? { provider:config.provider, scope:config.scope, key, kind, at } : null;
}

export function acceptedReceipt(config, input) {
  // O emissor sabe quantos destinatários incluiu; um evento Brevo isolado não prova isso.
  if (input?.recipientCount!==1) return null;
  const expected = config?.provider==='ses' ? 'payment.confirmed' : 'access.lifecycle';
  if (input.notification!==expected) return null;
  let id;
  if (config?.provider==='ses' && typeof input.smtpResponse==='string') {
    // Formato de sucesso do SES. '250 ... queued' do Mailtrap e ID MIME não correlacionam.
    id=/^250 Ok ([a-z0-9-]+)$/i.exec(input.smtpResponse.trim())?.[1];
  } else if (config?.provider==='brevo' && input.httpStatus===201) {
    id=input.messageId;
  }
  const result=fact(config,id,'accepted',isoTime(input.at));
  return result ? {...result, notification:input.notification} : null;
}

export function normalizeProviderObservation(config, event) {
  if (!event || typeof event!=='object' || Array.isArray(event)) return null;
  if (config?.provider==='brevo') {
    return fact(config,event['message-id'],knownBrevo.get(event.event),unixSeconds(event.ts_event));
  }
  if (config?.provider!=='ses' || !Array.isArray(event.mail?.destination) || event.mail.destination.length!==1) {
    return null;
  }
  const id=event.mail.messageId;
  switch(event.eventType) {
    case 'Delivery': return fact(config,id,'delivered',isoTime(event.delivery?.timestamp));
    case 'DeliveryDelay': return fact(config,id,'deferred',isoTime(event.deliveryDelay?.timestamp));
    case 'Bounce': {
      const type=event.bounce?.bounceType;
      const kind=type==='Permanent' ? 'hard_bounce'
        : type==='Transient' ? 'soft_failure'
        : type==='Undetermined' ? 'unknown_failure' : null;
      return fact(config,id,kind,isoTime(event.bounce?.timestamp));
    }
    default: return null;
  }
}
