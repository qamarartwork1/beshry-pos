var V='bsh-pos-v3.0.1';
var SHELL=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',function(e){self.skipWaiting();e.waitUntil(caches.open(V).then(function(c){return Promise.all(SHELL.map(function(u){return c.add(new Request(u,{cache:'reload'})).catch(function(){})}))}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.map(function(x){if(x!==V)return caches.delete(x)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){var r=e.request;if(r.method!=='GET')return;var u=new URL(r.url);if(u.origin!==location.origin)return;
if(r.mode==='navigate'){e.respondWith(fetch(r).then(function(x){var c=x.clone();caches.open(V).then(function(cc){cc.put('./index.html',c)});return x}).catch(function(){return caches.match('./index.html')}));return}
e.respondWith(caches.match(r).then(function(h){if(h){fetch(r).then(function(x){if(x&&x.ok)caches.open(V).then(function(cc){cc.put(r,x.clone())})}).catch(function(){});return h}
return fetch(r).then(function(x){if(x&&x.ok){var c=x.clone();caches.open(V).then(function(cc){cc.put(r,c)})}return x}).catch(function(){return caches.match('./index.html')})}))});
