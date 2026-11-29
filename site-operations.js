// Page-owned dialogs work even when browsers suppress native prompt/confirm.
window.askSiteQuestion = ({title, message, input = false, maxLength = 48}) => new Promise(resolve => {
  const dialog = document.createElement('dialog');dialog.className='site-question';
  const heading=document.createElement('h2');heading.textContent=title;heading.id='site-question-title';dialog.setAttribute('aria-labelledby',heading.id);
  const copy=document.createElement('p');copy.textContent=message;
  const form=document.createElement('form');form.method='dialog';
  let field;if(input){field=document.createElement('textarea');field.maxLength=maxLength;field.required=true;field.rows=3;field.setAttribute('aria-label',title);form.append(field);}
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent='取消';cancel.onclick=()=>dialog.close();
  const submit=document.createElement('button');submit.type='submit';submit.textContent=input?'寄出留言':'确认反馈';
  form.append(cancel,submit);dialog.append(heading,copy,form);document.body.append(dialog);
  let value=null;form.addEventListener('submit',e=>{if(input&&!field.value.trim()){e.preventDefault();return;}value=input?field.value.trim():true;});
  const previous=document.activeElement;dialog.addEventListener('close',()=>{resolve(value);dialog.remove();previous?.focus?.()},{once:true});dialog.showModal();(field||cancel).focus();
});
