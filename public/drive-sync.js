import { GOOGLE_CLIENT_ID,GOOGLE_DRIVE_SYNC_ENABLED } from './drive-config.js';

const DRIVE_SCOPE='https://www.googleapis.com/auth/drive.appdata';
async function driveFileName(accountEmail) {
  const normalized=String(accountEmail||'').trim().toLowerCase();
  if(!normalized) throw new Error('A conta local precisa ter um e-mail para sincronizar.');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(normalized));
  const suffix=Array.from(new Uint8Array(digest),(byte)=>byte.toString(16).padStart(2,'0')).join('');
  return `bolso-${suffix}.json`;
}
let accessToken='';
let tokenExpiresAt=0;
let googleLibraryPromise=null;

export const googleClientConfigured=()=>Boolean(GOOGLE_CLIENT_ID.trim());
export const driveSyncConfigured=()=>googleClientConfigured()&&GOOGLE_DRIVE_SYNC_ENABLED;
export const driveAuthorized=()=>Boolean(accessToken&&Date.now()<tokenExpiresAt-30000);

export function prepareGoogleDrive() {
  if(window.google?.accounts?.oauth2) return Promise.resolve();
  if(googleLibraryPromise) return googleLibraryPromise;
  googleLibraryPromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';
    script.async=true;
    script.onload=()=>window.google?.accounts?.oauth2?resolve():reject(new Error('Não consegui carregar o acesso Google.'));
    script.onerror=()=>reject(new Error('O Google não respondeu. Verifique a conexão e tente de novo.'));
    document.head.append(script);
  });
  return googleLibraryPromise;
}

export function connectGoogleDrive() {
  if(!driveSyncConfigured()) throw new Error('A sincronização com Drive ainda não foi habilitada.');
  if(!window.google?.accounts?.oauth2) throw new Error('O acesso Google ainda está carregando. Tente novamente em instantes.');
  return new Promise((resolve,reject)=>{
    const client=window.google.accounts.oauth2.initTokenClient({
      client_id:GOOGLE_CLIENT_ID.trim(),
      scope:DRIVE_SCOPE,
      callback:(response)=>{
        if(response.error||!response.access_token) { reject(new Error('Não foi possível autorizar o Google Drive.')); return; }
        accessToken=response.access_token;
        tokenExpiresAt=Date.now()+(Number(response.expires_in)||3600)*1000;
        resolve();
      },
      error_callback:(error)=>reject(new Error(error?.message||'A janela de autorização do Google foi fechada.')),
    });
    client.requestAccessToken({prompt:'select_account'});
  });
}

export async function signInWithGoogle() {
  if(!googleClientConfigured()) throw new Error('O login com Google ainda precisa do Client ID OAuth Web do projeto Bolso.');
  await prepareGoogleDrive();
  const token=await new Promise((resolve,reject)=>{
    const client=window.google.accounts.oauth2.initTokenClient({
      client_id:GOOGLE_CLIENT_ID.trim(),
      scope:'openid email profile',
      callback:(response)=>{
        if(response.error||!response.access_token) { reject(new Error('Não foi possível entrar com Google.')); return; }
        resolve(response.access_token);
      },
      error_callback:(error)=>reject(new Error(error?.message||'A janela de acesso Google foi fechada.')),
    });
    client.requestAccessToken({prompt:'select_account'});
  });
  const response=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});
  if(!response.ok) throw new Error('O Google não conseguiu confirmar sua conta. Tente novamente.');
  const profile=await response.json();
  if(!profile.email||profile.email_verified!==true) throw new Error('A conta Google não forneceu um e-mail verificado.');
  return {email:String(profile.email).trim().toLowerCase(),name:String(profile.name||profile.given_name||'').trim().slice(0,80)};
}

function authorizedHeaders(extra={}) {
  if(!driveAuthorized()) throw new Error('Conecte sua conta Google novamente para sincronizar.');
  return {Authorization:`Bearer ${accessToken}`,...extra};
}
async function driveRequest(url,options={}) {
  const response=await fetch(url,{...options,headers:authorizedHeaders(options.headers||{})});
  if(response.status===401) { accessToken=''; tokenExpiresAt=0; throw new Error('A autorização expirou. Conecte sua conta Google novamente.'); }
  if(!response.ok) {
    const details=await response.json().catch(()=>({}));
    throw new Error(details.error?.message||`O Google Drive respondeu com erro ${response.status}.`);
  }
  return response;
}
async function findBackup(accountEmail) {
  const fileName=await driveFileName(accountEmail);
  const query=`name='${fileName}' and 'appDataFolder' in parents and trashed=false`;
  const url='https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&pageSize=10&fields=files(id,name,modifiedTime)&q='+encodeURIComponent(query);
  const response=await driveRequest(url);
  const data=await response.json();
  return data.files?.[0]||null;
}
function uploadBody(metadata,content) {
  const boundary='bolso_'+crypto.randomUUID().replaceAll('-','');
  const body=`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${content}\r\n--${boundary}--`;
  return {body,contentType:`multipart/related; boundary=${boundary}`};
}
export async function writeDriveBackup(content,accountEmail) {
  const fileName=await driveFileName(accountEmail);
  const existing=await findBackup(accountEmail);
  const metadata={name:fileName,mimeType:'application/json',...(existing?{}:{parents:['appDataFolder']})};
  const multipart=uploadBody(metadata,content);
  const url='https://www.googleapis.com/upload/drive/v3/files'+(existing?'/'+encodeURIComponent(existing.id):'')+'?uploadType=multipart&fields=id,modifiedTime';
  const response=await driveRequest(url,{method:existing?'PATCH':'POST',headers:{'Content-Type':multipart.contentType},body:multipart.body});
  return response.json();
}
export async function readDriveBackup(accountEmail) {
  const file=await findBackup(accountEmail);
  if(!file) return null;
  const response=await driveRequest('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(file.id)+'?alt=media');
  return {file,content:await response.text()};
}
export async function deleteDriveBackup(accountEmail) {
  const file=await findBackup(accountEmail);
  if(!file) return false;
  await driveRequest('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(file.id),{method:'DELETE'});
  return true;
}
export function disconnectGoogleDrive() {
  accessToken='';
  tokenExpiresAt=0;
}

const toBase64=(bytes)=>{
  let binary='';
  for(let index=0;index<bytes.length;index+=0x8000) binary+=String.fromCharCode(...bytes.subarray(index,index+0x8000));
  return btoa(binary);
};
const fromBase64=(value)=>Uint8Array.from(atob(value),(char)=>char.charCodeAt(0));
async function deriveKey(passphrase,salt) {
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(passphrase),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function encryptDriveBackup(payload,passphrase) {
  if(passphrase.length<12) throw new Error('Use uma frase secreta de pelo menos 12 caracteres.');
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await deriveKey(passphrase,salt);
  const clear=new TextEncoder().encode(JSON.stringify(payload));
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,clear);
  return JSON.stringify({format:'bolso-drive-backup',version:1,kdf:'PBKDF2-SHA256-310000',cipher:'AES-256-GCM',salt:toBase64(salt),iv:toBase64(iv),data:toBase64(new Uint8Array(encrypted))});
}
export async function decryptDriveBackup(content,passphrase) {
  let envelope;
  try { envelope=JSON.parse(content); } catch { throw new Error('O arquivo do Drive não tem um formato válido.'); }
  if(envelope?.format!=='bolso-drive-backup'||envelope.version!==1||envelope.kdf!=='PBKDF2-SHA256-310000'||envelope.cipher!=='AES-256-GCM') throw new Error('O arquivo do Drive não é um backup criptografado compatível.');
  try {
    const key=await deriveKey(passphrase,fromBase64(envelope.salt));
    const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromBase64(envelope.iv)},key,fromBase64(envelope.data));
    return JSON.parse(new TextDecoder().decode(clear));
  } catch { throw new Error('A frase secreta está incorreta ou o backup foi danificado.'); }
}
