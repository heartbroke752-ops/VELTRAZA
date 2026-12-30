document.querySelector('button').onclick=async function(){
  const pass=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replaceAll('+','-').replaceAll('/','_').slice(0,43)
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('host/'+pass))
  const field=document.querySelector('input')
  field.value=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
  field.onclick=()=>field.select()
  document.querySelector('#host').href='/#host='+pass
  document.querySelector('section').hidden=false
  this.hidden=true
}
