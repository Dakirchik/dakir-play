// Games own their snapshot schema and keep stable storage keys across releases.
function gameSave(key,scope='local'){
  const store=()=>scope==='session'?sessionStorage:localStorage
  return {
    read(){
      try {return JSON.parse(store().getItem(key))} catch {return null}
    },
    write(value){
      try {store().setItem(key,JSON.stringify(value));return true} catch {return false}
    },
    clear(){
      try {store().removeItem(key);return true} catch {return false}
    }
  }
}
