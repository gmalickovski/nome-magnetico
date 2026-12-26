import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptedReceipt, normalizeProviderObservation } from './provider-observation.mjs';

const scope='00000000-0000-4000-8000-000000000001';
const secret=Buffer.alloc(32,17);
const ses={provider:'ses',scope,secret};
const brevo={provider:'brevo',scope,secret};
const nativeId='010201aabbccddee-11111111-2222-4333-8444-555555555555-000000';
const brevoNative='fixture.1201@relay.example.test';
const to='cliente-falso@example.test';
const stamp='2026-12-13T18:00:00.000Z';
const seconds=Date.parse(stamp)/1000;
const receipt={smtpResponse:'250 Ok '+nativeId,at:stamp,notification:'payment.confirmed',recipientCount:1};
const sesEvent={eventType:'Delivery',mail:{destination:[to],messageId:nativeId,commonHeaders:{messageId:'mime@example.test'}},delivery:{timestamp:stamp}};
const brevoEvent={event:'delivered','message-id':brevoNative,ts_event:seconds,email:to,subject:'somente fixture'};

test('SES associa recibo SMTP e evento pelo ID do provedor, não pelo MIME',()=>{
  const a=acceptedReceipt(ses,receipt);
  const d=normalizeProviderObservation(ses,sesEvent);
  assert.match(a.key,/^[0-9a-f]{64}$/);
  assert.deepEqual(d,{provider:'ses',scope,key:a.key,kind:'delivered',at:stamp});
  assert.equal(a.kind,'accepted');
  assert.equal(acceptedReceipt(ses,{...receipt,smtpResponse:'250 2.0.0 Ok: queued',messageId:nativeId}),null);
  assert.equal(acceptedReceipt(ses,{...receipt,smtpResponse:'250 Ok mime@example.test'}),null);
  assert.equal(normalizeProviderObservation(ses,{...sesEvent,mail:{destination:[to],commonHeaders:{messageId:nativeId}}}),null);
});

test('SES separa atraso, bounce definitivo, temporário esgotado e indeterminado',()=>{
  const event = (bounceType) => ({...sesEvent,eventType:'Bounce',bounce:{bounceType,timestamp:stamp}});
  assert.equal(normalizeProviderObservation(ses,event('Permanent')).kind,'hard_bounce');
  assert.equal(normalizeProviderObservation(ses,event('Transient')).kind,'soft_failure');
  assert.equal(normalizeProviderObservation(ses,event('Undetermined')).kind,'unknown_failure');
  assert.equal(normalizeProviderObservation(ses,event('Fake')),null);
  assert.equal(normalizeProviderObservation(ses,{...sesEvent,eventType:'DeliveryDelay',deliveryDelay:{timestamp:stamp}}).kind,'deferred');
});

test('Brevo correlaciona HTTP 201 com callback, inclusive quando o recibo usa <…>',()=>{
  const a=acceptedReceipt(brevo,{httpStatus:201,messageId:'<'+brevoNative+'>',at:'2026-12-13T18:00:00Z',notification:'access.lifecycle',recipientCount:1});
  const d=normalizeProviderObservation(brevo,brevoEvent);
  assert.deepEqual(d,{provider:'brevo',scope,key:a.key,kind:'delivered',at:stamp});
  for(const [event,kind] of [['soft_bounce','soft_failure'],['hard_bounce','hard_bounce'],['blocked','blocked'],['deferred','deferred']]){
    assert.equal(normalizeProviderObservation(brevo,{...brevoEvent,event}).kind,kind);
  }
  assert.equal(normalizeProviderObservation(brevo,{...brevoEvent,event:'request'}),null);
  assert.equal(acceptedReceipt(brevo,{httpStatus:200,messageId:brevoNative,at:stamp,notification:'access.lifecycle',recipientCount:1}),null);
});

test('não propaga dados pessoais, URL, assunto, ID bruto ou chave do remetente',()=>{
  const result=normalizeProviderObservation(brevo,{...brevoEvent,link:'https://example.test/privado',reason:to,headers:{id:brevoNative}});
  assert.deepEqual(Object.keys(result).sort(),['at','key','kind','provider','scope']);
  assert.doesNotMatch(JSON.stringify(result),/cliente-falso|privado|relay\.example|fixture/);
  assert.notEqual(result.key,normalizeProviderObservation({...brevo,scope:'00000000-0000-4000-8000-000000000002'},brevoEvent).key);
  assert.notEqual(result.key,normalizeProviderObservation({...brevo,secret:Buffer.alloc(32,18)},brevoEvent).key);
});

test('rejeita escopo desconhecido, múltiplos destinatários e timestamps inválidos',()=>{
  assert.equal(acceptedReceipt(ses,{...receipt,recipientCount:2}),null);
  assert.equal(acceptedReceipt(ses,{...receipt,notification:'access.lifecycle'}),null);
  assert.equal(acceptedReceipt(ses,{...receipt,at:'2026-02-31T18:00:00Z'}),null);
  assert.equal(normalizeProviderObservation(ses,{...sesEvent,mail:{destination:[to,to],messageId:nativeId}}),null);
  assert.equal(normalizeProviderObservation({...ses,scope:'forged'},sesEvent),null);
  assert.equal(normalizeProviderObservation({...ses,secret:Buffer.alloc(8)},sesEvent),null);
  assert.equal(normalizeProviderObservation(brevo,{...brevoEvent,ts_event:seconds*1000}),null);
  assert.equal(normalizeProviderObservation(brevo,{...brevoEvent,ts_event:null,ts_epoch:seconds*1000}),null);
});
