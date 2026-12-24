"use strict";
(()=>{const h=new URLSearchParams(location.hash.slice(1)),q=new URLSearchParams(location.search);
if(h.has("access_token")||h.has("error")||h.has("error_code")||q.has("error")||q.has("error_code")||q.has("code")){
 const target=new URL("./reset-password.html",location.href);target.hash=location.hash;target.search=location.search;
 history.replaceState(null,"",location.pathname);location.replace(target.href);
}})();