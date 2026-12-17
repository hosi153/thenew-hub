/* Shared Firestore REST encoding helpers. Kept free of the Firebase SDK so
   security code (and tests in Node) can use them without loading the SDK. */
export function withAbortTimeout(ms){
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(), ms);
  return { signal: controller.signal, clear: ()=>clearTimeout(timer) };
}
/* Best-effort mapping from an HTTP status to a Firestore-style error code, so
   callers can distinguish "no permission" from "network unreachable" etc. */
export function classifyRestError(status, bodyText){
  let code = 'unknown';
  if(status===403) code = 'permission-denied';
  else if(status===404) code = 'not-found';
  else if(status===429) code = 'resource-exhausted';
  else if(status>=500) code = 'unavailable';
  const err = new Error(`rest-${status}${bodyText ? ': '+bodyText.slice(0,150) : ''}`);
  err.code = code;
  return err;
}

export function toFirestoreValue(v){
  if(v === null || v === undefined) return {nullValue: null};
  if(typeof v === 'boolean') return {booleanValue: v};
  if(typeof v === 'number') return Number.isInteger(v) ? {integerValue: String(v)} : {doubleValue: v};
  if(typeof v === 'string') return {stringValue: v};
  if(Array.isArray(v)) return {arrayValue: {values: v.map(toFirestoreValue)}};
  if(typeof v === 'object') return {mapValue: {fields: toFirestoreFields(v)}};
  return {stringValue: String(v)};
}
export function toFirestoreFields(obj){
  const fields = {};
  Object.entries(obj || {}).forEach(([k,v])=>{ fields[k] = toFirestoreValue(v); });
  return fields;
}
export function fromFirestoreValue(v){
  if(!v) return null;
  if('stringValue' in v) return v.stringValue;
  if('booleanValue' in v) return v.booleanValue;
  if('integerValue' in v) return parseInt(v.integerValue,10);
  if('doubleValue' in v) return v.doubleValue;
  if('nullValue' in v) return null;
  if('mapValue' in v) return fromFirestoreFields((v.mapValue && v.mapValue.fields) || {});
  if('arrayValue' in v) return ((v.arrayValue && v.arrayValue.values) || []).map(fromFirestoreValue);
  return null;
}
export function fromFirestoreFields(fields){
  const obj = {};
  Object.entries(fields || {}).forEach(([k,v])=>{ obj[k] = fromFirestoreValue(v); });
  return obj;
}
