import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';

const categoriesFallback = ['Telemóveis e computadores','Roupa e calçado','Carros e motorizadas','Móveis e electrodomésticos','Alimentos','Materiais de construção','Produtos por grosso','Beleza e cuidados pessoais','Desporto e lazer','Outros'];
const categoryIcons = ['📱','👕','🚗','🛋️','🥬','🧱','📦','💄','⚽','🛍️'];
const money = n => new Intl.NumberFormat('pt-AO').format(Number(n || 0)) + ' Kz';
const credits = n => new Intl.NumberFormat('pt-AO',{maximumFractionDigits:3}).format(Number(n || 0));
const publicImage = path => path?.startsWith('http') ? path : path ? supabase?.storage.from('marketplace-media').getPublicUrl(path).data.publicUrl : '';

export default function App() {
  const [page,setPage] = useState('home');
  const [session,setSession] = useState(null);
  const [isAdmin,setIsAdmin] = useState(false);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [mode,setMode] = useState('login');
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [name,setName] = useState('');
  const [username,setUsername] = useState('');
  const [accountType,setAccountType] = useState('personal');
  const [search,setSearch] = useState('');
  const [categories,setCategories] = useState([]);
  const [listings,setListings] = useState([]);
  const [ads,setAds] = useState([]);
  const [wallet,setWallet] = useState(null);
  const [topups,setTopups] = useState([]);
  const [notifications,setNotifications] = useState([]);
  const [myListings,setMyListings] = useState([]);
  const [profiles,setProfiles] = useState([]);
  const [badges,setBadges] = useState([]);
  const [activeBadges,setActiveBadges] = useState([]);
  const [reviews,setReviews] = useState([]);
  const [myBadge,setMyBadge] = useState(null);
  const [profileData,setProfileData] = useState(null);
  const [profileDraft,setProfileDraft] = useState({display_name:'',username:'',store_name:'',bio:'',province:'',whatsapp:''});
  const [avatarFile,setAvatarFile] = useState(null);
  const [coverFile,setCoverFile] = useState(null);
  const [avatarPreview,setAvatarPreview] = useState('');
  const [coverPreview,setCoverPreview] = useState('');
  const [transactions,setTransactions] = useState([]);
  const [reports,setReports] = useState([]);
  const [adminAds,setAdminAds] = useState([]);
  const [adminTopups,setAdminTopups] = useState([]);
  const [adminListings,setAdminListings] = useState([]);
  const [adminTransactions,setAdminTransactions] = useState([]);
  const [adminWallets,setAdminWallets] = useState([]);
  const [adminUserSearch,setAdminUserSearch] = useState('');
  const [adminTab,setAdminTab] = useState('overview');
  const [topupAmount,setTopupAmount] = useState('150');
  const [instructions,setInstructions] = useState({});
  const [listing,setListing] = useState({title:'',description:'',price_kz:'',condition:'new',province:'Luanda',city:'',category_id:'',contact_whatsapp:''});
  const [listingFiles,setListingFiles] = useState([]);
  const [adForm,setAdForm] = useState({title:'',subtitle:'',image_url:'',target_url:'',priority:'0',starts_at:'',ends_at:'',is_active:true});
  const [adFile,setAdFile] = useState(null);
  const [editingAd,setEditingAd] = useState(null);
  const [chatWith,setChatWith] = useState(null);
  const [conversationId,setConversationId] = useState(null);
  const [messages,setMessages] = useState([]);
  const [messageText,setMessageText] = useState('');

  const loadPublic = useCallback(async () => {
    if (!supabase) return;
    const [{data:cats},{data:adData},{data:items},{data:activeBadgeData},{data:reviewData}] = await Promise.all([
      supabase.from('categories').select('id,name').eq('is_active',true).order('sort_order'),
      supabase.from('sponsored_ads').select('*').eq('is_active',true).lte('starts_at',new Date().toISOString()).or('ends_at.is.null,ends_at.gt.'+new Date().toISOString()).order('priority',{ascending:false}).limit(8),
      supabase.from('listings').select('id,title,description,price_kz,condition,province,city,category_id,seller_id,created_at,profiles(display_name,store_name,username,avatar_url),listing_images(storage_path,sort_order)').eq('status','active').order('created_at',{ascending:false}).limit(60),
      supabase.from('blue_badges').select('user_id,expires_at').eq('verification_status','verified').gt('expires_at',new Date().toISOString()),
      supabase.from('reviews').select('seller_id,rating')
    ]);
    setCategories(cats || []);
    setAds(adData || []);
    setActiveBadges(activeBadgeData || []);
    setReviews(reviewData || []);
    setListings((items || []).map(x=>({...x,image:publicImage([...(x.listing_images||[])].sort((a,b)=>a.sort_order-b.sort_order)[0]?.storage_path)})));
  },[]);

  const loadAccount = useCallback(async user => {
    if (!supabase || !user) return;
    const [{data:w},{data:t},{data:n},{data:mine},{data:profile}] = await Promise.all([
      supabase.from('wallets').select('balance_credits').eq('user_id',user.id).maybeSingle(),
      supabase.from('credit_topup_requests').select('*').eq('user_id',user.id).order('created_at',{ascending:false}).limit(20),
      supabase.from('notifications').select('*').eq('user_id',user.id).order('created_at',{ascending:false}).limit(20),
      supabase.from('listings').select('id,title,status,price_kz,created_at').eq('seller_id',user.id).order('created_at',{ascending:false}),
      supabase.from('profiles').select('id,account_type,username,display_name,store_name,email,phone,avatar_url,cover_url,bio,province,whatsapp,free_listing_used,free_listings_used,listing_bonus_slots,is_suspended').eq('id',user.id).maybeSingle()
    ]);
    if(profile?.is_suspended){await supabase.auth.signOut();setNotice('A tua conta está suspensa. Contacta a administração.');return;}
    const {data:badgeData}=await supabase.from('blue_badges').select('expires_at,verification_status').eq('user_id',user.id).eq('verification_status','verified').gt('expires_at',new Date().toISOString()).order('expires_at',{ascending:false}).limit(1).maybeSingle();
    setMyBadge(badgeData||null);
    setProfileData(profile||null);
    setProfileDraft({display_name:profile?.display_name||'',username:profile?.username||'',store_name:profile?.store_name||'',bio:profile?.bio||'',province:profile?.province||'',whatsapp:profile?.whatsapp||''});
    const {data:tx}=await supabase.from('credit_transactions').select('id,type,amount_credits,amount_kz,description,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(30);
    setTransactions(tx||[]);
    setWallet({...({balance_credits:0}),...(w||{}),listing_bonus_slots:profile?.listing_bonus_slots||0}); setTopups(t||[]); setNotifications(n||[]); setMyListings(mine||[]);
    const {data:adminFlag} = await supabase.rpc('is_current_user_admin');
    setIsAdmin(Boolean(adminFlag));
  },[]);

  const loadAdmin = useCallback(async () => {
    if (!supabase || !isAdmin) return;
    const [{data:u},{data:t},{data:b},{data:r},{data:a},{data:l},{data:tx},{data:w}] = await Promise.all([
      supabase.from('profiles').select('id,account_type,username,display_name,store_name,email,is_suspended,created_at').order('created_at',{ascending:false}).limit(150),
      supabase.from('credit_topup_requests').select('*,profiles(display_name,store_name,username)').order('created_at',{ascending:false}).limit(100),
      supabase.from('blue_badges').select('*,profiles(display_name,store_name,username,account_type)').order('created_at',{ascending:false}).limit(100),
      supabase.from('reports').select('*').order('created_at',{ascending:false}).limit(100),
      supabase.from('sponsored_ads').select('*').order('created_at',{ascending:false}).limit(100),
      supabase.from('listings').select('id,title,status,price_kz,created_at,profiles(display_name,store_name,username)').order('created_at',{ascending:false}).limit(100),
      supabase.from('credit_transactions').select('user_id,type,amount_credits,amount_kz,description,created_at').order('created_at',{ascending:false}).limit(500),
      supabase.from('wallets').select('user_id,balance_credits').limit(1000)
    ]);
    setProfiles(u||[]);setAdminTopups(t||[]);setBadges(b||[]);setReports(r||[]);setAdminAds(a||[]);setAdminListings(l||[]);setAdminTransactions(tx||[]);setAdminWallets(w||[]);
  },[isAdmin]);

  useEffect(()=>{
    if (!supabase) return;
    supabase.auth.getSession().then(async ({data})=>{setSession(data.session);if(data.session)await loadAccount(data.session.user);});
    const {data:{subscription}}=supabase.auth.onAuthStateChange(async (_event,s)=>{setSession(s);if(s)await loadAccount(s.user);else{setIsAdmin(false);setWallet(null);}});
    loadPublic();
    return ()=>subscription.unsubscribe();
  },[loadAccount,loadPublic]);

  useEffect(()=>{if(isAdmin)loadAdmin();},[isAdmin,loadAdmin]);

  const filteredListings = useMemo(()=>listings.filter(p=>(p.title+' '+(p.description||'')+' '+(p.province||'')+' '+(p.city||'')).toLowerCase().includes(search.toLowerCase())),[listings,search]);
  const sellerStats = useMemo(()=>reviews.reduce((acc,r)=>{const x=acc[r.seller_id]||{sum:0,count:0};x.sum+=Number(r.rating||0);x.count+=1;acc[r.seller_id]=x;return acc;},{}),[reviews]);

  async function authenticate(e){
    e.preventDefault();setBusy(true);setNotice('');
    if(!supabase){setNotice('Falta configurar a ligação ao Supabase.');setBusy(false);return;}
    const result=mode==='signup'
      ? await supabase.auth.signUp({email,password,options:{data:{account_type:accountType,display_name:name,username,store_name:accountType==='store'?name:null}}})
      : await supabase.auth.signInWithPassword({email,password});
    setBusy(false);
    if(result.error){setNotice(result.error.message);return;}
    if(mode==='signup')setNotice('Conta criada. Confirma o email para iniciar sessão.');
    else{await loadAccount(result.data.user);setPage('account');setNotice('Sessão iniciada.');}
  }
  function openAdminPanel(){
    const allowedEmail='francislisboa5@gmail.com';
    if(!session){setNotice('Para entrar no painel administrativo, inicia sessão com o email autorizado.');setPage('auth');setMode('login');setEmail(allowedEmail);return;}
    if((session.user.email||'').trim().toLowerCase()!==allowedEmail){setNotice('Acesso reservado ao email administrativo autorizado.');return;}
    if(!isAdmin){setNotice('Este email ainda não tem a função administrativa activa na base de dados.');return;}
    setAdminTab('overview');setPage('admin');
  }
  async function logout(){await supabase?.auth.signOut();setPage('home');setNotice('Sessão terminada.');}
  async function refreshAll(){await loadPublic();if(session)await loadAccount(session.user);if(isAdmin)await loadAdmin();}

  async function submitListing(e){
    e.preventDefault();if(!session){setPage('auth');return;}setBusy(true);setNotice('');
    const {data:item,error} = await supabase.from('listings').insert({...listing,seller_id:session.user.id,price_kz:Number(listing.price_kz),category_id:listing.category_id||null}).select('id').single();
    if(error){setNotice(error.message);setBusy(false);return;}
    for(let i=0;i<listingFiles.length;i++){
      const file=listingFiles[i];const ext=file.name.split('.').pop().toLowerCase();const path=session.user.id+'/'+crypto.randomUUID()+'.'+ext;
      const upload=await supabase.storage.from('marketplace-media').upload(path,file,{contentType:file.type,upsert:false});
      if(upload.error){setNotice('Anúncio criado, mas uma fotografia falhou: '+upload.error.message);continue;}
      const saved=await supabase.from('listing_images').insert({listing_id:item.id,storage_path:path,sort_order:i});
      if(saved.error)setNotice('Anúncio criado, mas não foi possível associar uma fotografia.');
    }
    setBusy(false);setListingFiles([]);setListing({title:'',description:'',price_kz:'',condition:'new',province:'Luanda',city:'',category_id:'',contact_whatsapp:''});
    setNotice('Anúncio enviado para aprovação.');setPage('account');await refreshAll();
  }

  async function saveProfile(e){
    e.preventDefault();if(!session)return;setBusy(true);let avatarUrl=profileData?.avatar_url||null;let coverUrl=profileData?.cover_url||null;
    for(const [file,kind] of [[avatarFile,'avatar'],[coverFile,'cover']]){if(!file)continue;const ext=(file.name.split('.').pop()||'jpg').toLowerCase();const path=session.user.id+'/'+kind+'-'+Date.now()+'-'+crypto.randomUUID()+'.'+ext;const up=await supabase.storage.from('marketplace-media').upload(path,file,{contentType:file.type,upsert:false});if(up.error){setNotice('Não foi possível carregar '+(kind==='avatar'?'a foto de perfil':'a foto de capa')+': '+up.error.message);setBusy(false);return;}if(kind==='avatar')avatarUrl=publicImage(path);else coverUrl=publicImage(path);}
    const payload={display_name:profileDraft.display_name.trim(),username:profileDraft.username.trim().toLowerCase().replace(/^@/,''),store_name:profileData?.account_type==='store'?(profileDraft.store_name.trim()||profileDraft.display_name.trim()):null,bio:profileDraft.bio.trim()||null,province:profileDraft.province.trim()||null,whatsapp:profileDraft.whatsapp.trim()||null,avatar_url:avatarUrl,cover_url:coverUrl};
    const {data,error}=await supabase.from('profiles').update(payload).eq('id',session.user.id).select('*').single();setBusy(false);
    if(error){setNotice(error.code==='23505'?'Este nome de utilizador já está em uso.':error.message);return;}
    setProfileData(data);setAvatarFile(null);setCoverFile(null);setAvatarPreview('');setCoverPreview('');setNotice('Perfil actualizado com sucesso.');await loadPublic();
  }

  async function requestTopup(e){
    e.preventDefault();setBusy(true);
    const {data,error}=await supabase.rpc('request_credit_topup',{p_amount_kz:Number(topupAmount)});
    setBusy(false);
    if(error)setNotice(error.message);else{setNotice('Pedido de carregamento enviado. A administração vai enviar as instruções de pagamento.');await loadAccount(session.user);}
  }
  async function buyBadge(){if(!confirm('Comprar o Selo Azul por '+(session.user.user_metadata?.account_type==='store'?'2.500':'1.000')+' Kz em créditos, válido por 30 dias?'))return;setBusy(true);const {error}=await supabase.rpc('purchase_blue_badge');setBusy(false);setNotice(error?.message||'Selo Azul activado.');await loadAccount(session.user);}
  async function buyListingPackage(){if(!confirm('Usar 5 créditos (150 Kz) para receber 2 publicações adicionais?'))return;setBusy(true);const {error}=await supabase.rpc('purchase_listing_package');setBusy(false);setNotice(error?.message||'Pacote de 2 publicações activado.');await loadAccount(session.user);}

  async function openChat(seller){
    if(!session){setPage('auth');return;}if(seller===session.user.id){setNotice('Este é o teu anúncio.');return;}
    const [one,two]=[session.user.id,seller].sort();
    let {data:conv,error}=await supabase.from('conversations').select('id').eq('participant_one',one).eq('participant_two',two).maybeSingle();
    if(!conv){const made=await supabase.from('conversations').insert({participant_one:one,participant_two:two}).select('id').single();if(made.error && made.error.code!=='23505'){setNotice(made.error.message);return;}conv=made.data;if(!conv){const again=await supabase.from('conversations').select('id').eq('participant_one',one).eq('participant_two',two).single();conv=again.data;}}
    setChatWith(seller);setConversationId(conv.id);const {data:msgs}=await supabase.from('messages').select('*').eq('conversation_id',conv.id).order('created_at');setMessages(msgs||[]);setPage('chat');
  }
  async function sendMessage(e){e.preventDefault();if(!messageText.trim()||!conversationId)return;const {data,error}=await supabase.from('messages').insert({conversation_id:conversationId,sender_id:session.user.id,body:messageText.trim()}).select('*').single();if(error){setNotice(error.message);return;}setMessages(v=>[...v,data]);setMessageText('');}
  async function refreshMessages(){if(!conversationId)return;const {data}=await supabase.from('messages').select('*').eq('conversation_id',conversationId).order('created_at');setMessages(data||[]);}
  async function reviewSeller(sellerId){if(!session){setPage('auth');return;}if(sellerId===session.user.id){setNotice('Não podes avaliar a tua própria conta.');return;}const raw=prompt('Classificação de 1 a 5 estrelas:');if(raw===null)return;const rating=Number(raw);if(!Number.isInteger(rating)||rating<1||rating>5){setNotice('Escolhe uma classificação entre 1 e 5.');return;}const comment=prompt('Comentário opcional:')||null;const {error}=await supabase.from('reviews').insert({seller_id:sellerId,reviewer_id:session.user.id,rating,comment});if(error)setNotice(error.code==='23505'?'Já enviaste uma avaliação para este vendedor.':error.message);else{setNotice('Avaliação enviada. Obrigado!');await loadPublic();}}
  async function reportListing(listingId,sellerId){if(!session){setPage('auth');return;}const reason=prompt('Motivo da denúncia (ex.: fraude, produto proibido, informação falsa):');if(!reason?.trim())return;const details=prompt('Detalhes adicionais (opcional):')||null;const {error}=await supabase.from('reports').insert({reporter_id:session.user.id,listing_id:listingId,reported_user_id:sellerId,reason:reason.trim(),details});setNotice(error?.message||'Denúncia enviada à equipa de moderação.');}

  async function sendInstructions(id){const text=instructions[id]||prompt('Instruções/referência de pagamento:');if(!text)return;const {error}=await supabase.rpc('admin_set_topup_instructions',{p_request_id:id,p_instructions:text});setNotice(error?.message||'Instruções enviadas.');await loadAdmin();}
  async function reviewTopup(id,approve){const note=prompt(approve?'Nota opcional da aprovação:':'Motivo da rejeição:')||null;const {error}=await supabase.rpc('admin_review_topup',{p_request_id:id,p_approve:approve,p_note:note});setNotice(error?.message||(approve?'Pagamento aprovado e créditos adicionados.':'Pedido rejeitado.'));await loadAdmin();}
  async function suspendUser(id,suspended){if(!confirm(suspended?'Suspender esta conta?':'Reactivar esta conta?'))return;const {error}=await supabase.rpc('admin_set_user_suspension',{p_user_id:id,p_suspended:suspended});setNotice(error?.message||'Estado da conta actualizado.');await loadAdmin();}
  async function adjustCredits(user){const raw=prompt('Quantidade de créditos para ajustar. Usa número positivo para adicionar ou negativo para retirar:');if(raw===null)return;const amount=Number(raw.replace(',','.'));if(!Number.isFinite(amount)||amount===0){setNotice('Indica uma quantidade válida.');return;}const description=prompt('Motivo do ajuste:')||'Ajuste administrativo';const {error}=await supabase.rpc('admin_adjust_credits',{p_user_id:user.id,p_amount_credits:amount,p_description:description});setNotice(error?.message||(amount>0?'Créditos adicionados.':'Créditos retirados.'));await loadAdmin();}
  async function setBadgeStatus(id,status){const action=status==='verified'?'activar por 30 dias':status==='revoked'?'revogar':'colocar pendente';if(!confirm('Queres '+action+' este Selo Azul?'))return;const {error}=await supabase.rpc('admin_set_badge_status',{p_badge_id:id,p_status:status,p_days:30});setNotice(error?.message||'Estado do Selo Azul actualizado.');await loadAdmin();}
  async function moderateListing(id,status){const {error}=await supabase.from('listings').update({status}).eq('id',id);setNotice(error?.message||'Anúncio actualizado.');await loadAdmin();await loadPublic();}
  async function moderateReport(id,status){const {error}=await supabase.from('reports').update({status}).eq('id',id);setNotice(error?.message||'Denúncia actualizada.');await loadAdmin();}

  async function saveAd(e){
    e.preventDefault();setBusy(true);let imageUrl=adForm.image_url;
    if(adFile){const ext=adFile.name.split('.').pop().toLowerCase();const path=session.user.id+'/ads/'+crypto.randomUUID()+'.'+ext;const up=await supabase.storage.from('marketplace-media').upload(path,adFile,{contentType:adFile.type});if(up.error){setNotice(up.error.message);setBusy(false);return;}imageUrl=publicImage(path);}
    const args={p_id:editingAd,p_title:adForm.title,p_subtitle:adForm.subtitle,p_image_url:imageUrl,p_target_url:adForm.target_url||null,p_priority:Number(adForm.priority||0),p_starts_at:adForm.starts_at?new Date(adForm.starts_at).toISOString():new Date().toISOString(),p_ends_at:adForm.ends_at?new Date(adForm.ends_at).toISOString():null,p_is_active:adForm.is_active};
    const {error}=await supabase.rpc('admin_save_sponsored_ad',args);setBusy(false);setNotice(error?.message||'Publicidade guardada e publicada.');setAdForm({title:'',subtitle:'',image_url:'',target_url:'',priority:'0',starts_at:'',ends_at:'',is_active:true});setAdFile(null);setEditingAd(null);await loadAdmin();await loadPublic();
  }
  function editAd(ad){setEditingAd(ad.id);setAdForm({title:ad.title,subtitle:ad.subtitle,image_url:ad.image_url,target_url:ad.target_url||'',priority:String(ad.priority),starts_at:ad.starts_at?.slice(0,16)||'',ends_at:ad.ends_at?.slice(0,16)||'',is_active:ad.is_active});setAdFile(null);window.scrollTo({top:0,behavior:'smooth'});}
  async function markRead(id){await supabase.from('notifications').update({is_read:true}).eq('id',id);setNotifications(v=>v.map(n=>n.id===id?{...n,is_read:true}:n));}

  const cats=categories.length?categories:categoriesFallback.map((name,i)=>({id:String(i),name}));
  const pageTitle={home:'Mercado Kwanza',auth:'A tua conta',account:'A minha conta',sell:'Publicar produto',wallet:'Carteira e créditos',admin:'Painel administrativo',privacy:'Política de Privacidade',chat:'Mensagens'}[page]||'Mercado Kwanza';

  return <div className="shell">
    <header><a className="logo" onClick={()=>setPage('home')}><img src="/market-kwanza-logo.svg" alt="Mercado Kwanza"/><span>Mercado Kwanza<small>COMPRAR • VENDER • CONECTAR</small></span></a><div className="header-actions"><button className="admin-header-btn" onClick={openAdminPanel}>⚙ Painel Admin</button>{session&&<button className="outline" onClick={()=>setPage('wallet')}>◈ {credits(wallet?.balance_credits)} cr.</button>}<button className="outline" onClick={()=>setPage(session?'account':'auth')}>{session?'Minha conta':'Entrar'}</button></div></header>
    {page==='home'&&<>
      <section className="hero"><div><label>O MERCADO DE ANGOLA</label><h1>Encontra. Compra.<br/><i>Vende com confiança.</i></h1><p>Descobre produtos perto de ti ou anuncia o que tens para vender.</p><button className="gold" onClick={()=>setPage(session?'sell':'auth')}>＋ Publicar produto</button></div><div className="hero-icon"><img src="/market-kwanza-logo.svg" alt=""/></div></section>
      {ads.length>0&&<section className="sponsored-wrap"><div className="sponsored-heading"><b>Patrocinados para ti</b><span>Ofertas em destaque</span></div><div className="sponsored-row">{ads.map(ad=><a className="sponsored-card" key={ad.id} href={ad.target_url||'#'} target={ad.target_url?'_blank':undefined} rel="noreferrer"><img src={ad.image_url} alt={ad.title}/><div><small>ANÚNCIO PATROCINADO</small><b>{ad.title}</b><span>{ad.subtitle}</span></div></a>)}</div></section>}
      <section className="search"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="O que estás à procura?"/><button onClick={()=>document.getElementById('products')?.scrollIntoView({behavior:'smooth'})}>Pesquisar</button></section>
      <section className="section"><label>EXPLORA</label><h2>Comprar por categoria</h2><div className="cats">{cats.map((c,i)=><button key={c.id} onClick={()=>{setSearch(c.name);document.getElementById('products')?.scrollIntoView({behavior:'smooth'})}}><span>{categoryIcons[i%categoryIcons.length]}</span>{c.name}</button>)}</div></section>
      <section className="section" id="products"><label>NOVIDADES</label><h2>Produtos em destaque</h2>{filteredListings.length?<div className="grid">{filteredListings.map(p=><article key={p.id}><div className="photo">{p.image?<img src={p.image} alt={p.title}/>:<span>🛍️</span>}</div><div className="pinfo"><b>{p.title}</b><strong>{money(p.price_kz)}</strong><small>📍 {p.city?p.city+', ':''}{p.province}</small><small>{p.profiles?.store_name||p.profiles?.display_name||'Vendedor'} {p.profiles?.username?'@'+p.profiles.username:''} {activeBadges.some(b=>b.user_id===p.seller_id)&&<span className="verified-mark" title="Selo Azul activo">✓</span>}</small>{sellerStats[p.seller_id]?.count>0&&<small className="seller-rating">★ {(sellerStats[p.seller_id].sum/sellerStats[p.seller_id].count).toFixed(1)} ({sellerStats[p.seller_id].count} avaliações)</small>}<div className="card-actions"><button className="outline small-btn" onClick={()=>openChat(p.seller_id)}>Contactar</button><button className="outline small-btn" onClick={()=>reviewSeller(p.seller_id)}>Avaliar</button><button className="outline small-btn" onClick={()=>reportListing(p.id,p.seller_id)}>Denunciar</button></div></div></article>)}</div>:<div className="empty"><span>🛒</span><b>Ainda não há anúncios publicados.</b><p>Os produtos dos vendedores vão aparecer aqui.</p><button className="outline" onClick={()=>setPage(session?'sell':'auth')}>Ser o primeiro a anunciar</button></div>}</section>
    </>}
    {page==='auth'&&<section className="auth"><div className="panel"><label>MERCADO KWANZA</label><h2>{mode==='login'?'Entra na tua conta':'Cria a tua conta'}</h2><p>Compra e vende em todo o território angolano.</p><form onSubmit={authenticate}>{mode==='signup'&&<><input required placeholder="Nome ou nome da loja" value={name} onChange={e=>setName(e.target.value)}/><input required minLength="3" placeholder="Nome de utilizador" value={username} onChange={e=>setUsername(e.target.value)}/><select value={accountType} onChange={e=>setAccountType(e.target.value)}><option value="personal">Vendedor individual</option><option value="store">Loja</option></select></>}<input required type="email" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)}/><input required type="password" minLength="6" placeholder="Palavra-passe" value={password} onChange={e=>setPassword(e.target.value)}/><button className="gold" disabled={busy}>{busy?'Aguarda...':mode==='login'?'Entrar':'Criar conta'}</button></form><button className="link" onClick={()=>setMode(mode==='login'?'signup':'login')}>{mode==='login'?'Ainda não tens conta? Criar conta':'Já tens conta? Entrar'}</button></div></section>}
    {page==='sell'&&<section className="auth"><div className="panel wide-panel"><label>ANUNCIAR NO MERCADO</label><h2>Publicar produto</h2><p>O anúncio será enviado para aprovação antes de aparecer publicamente.</p><form onSubmit={submitListing}><input required minLength="3" placeholder="Nome do produto" value={listing.title} onChange={e=>setListing({...listing,title:e.target.value})}/><textarea required placeholder="Descrição do produto" value={listing.description} onChange={e=>setListing({...listing,description:e.target.value})}/><input required type="number" min="1" placeholder="Preço em Kz" value={listing.price_kz} onChange={e=>setListing({...listing,price_kz:e.target.value})}/><select value={listing.category_id} onChange={e=>setListing({...listing,category_id:e.target.value})}><option value="">Escolher categoria</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><select value={listing.condition} onChange={e=>setListing({...listing,condition:e.target.value})}><option value="new">Novo</option><option value="used">Usado</option></select><input required placeholder="Província" value={listing.province} onChange={e=>setListing({...listing,province:e.target.value})}/><input placeholder="Cidade / Município" value={listing.city} onChange={e=>setListing({...listing,city:e.target.value})}/><input placeholder="WhatsApp para contacto" value={listing.contact_whatsapp} onChange={e=>setListing({...listing,contact_whatsapp:e.target.value})}/><label className="file-label">Fotografias (máximo 5)<input type="file" accept="image/*" multiple onChange={e=>setListingFiles([...e.target.files].slice(0,5))}/></label><button className="gold" disabled={busy}>{busy?'A publicar...':'Enviar anúncio para aprovação'}</button></form><p>Tens até 10 publicações gratuitas. Já utilizaste {profileData?.free_listings_used||0}; restam {Math.max(0,10-(profileData?.free_listings_used||0))}. Publicações extra: {wallet?.listing_bonus_slots||0}. Cada pacote custa 150 Kz (5 créditos) e dá 2 publicações.</p></div></section>}
    {page==='account'&&<section className="section account-section"><label>ÁREA DO UTILIZADOR</label><h2>Olá, {session?.user?.user_metadata?.display_name||session?.user?.email}</h2><div className="profile-editor account-card"><div className="profile-cover" style={{backgroundImage:(coverPreview||profileData?.cover_url)?'url('+(coverPreview||profileData.cover_url)+')':undefined}}><span>Capa do perfil</span></div><div className="profile-heading">{(avatarPreview||profileData?.avatar_url)?<img src={avatarPreview||profileData.avatar_url} alt="Fotografia de perfil"/>:<span className="avatar-placeholder">{(profileDraft.display_name||'MK').slice(0,1).toUpperCase()}</span>}<div><b>{profileDraft.display_name||'O teu perfil'}</b><small>@{profileDraft.username||'utilizador'} · {profileData?.account_type==='store'?'Loja':'Vendedor individual'}</small></div>{myBadge&&<span className="verified-mark">✓</span>}</div><h3>Editar perfil</h3><form className="profile-form" onSubmit={saveProfile}><label>Foto de perfil<input type="file" accept="image/*" onChange={e=>{const file=e.target.files?.[0]||null;setAvatarFile(file);setAvatarPreview(file?URL.createObjectURL(file):'');}}/></label><label>Foto de capa<input type="file" accept="image/*" onChange={e=>{const file=e.target.files?.[0]||null;setCoverFile(file);setCoverPreview(file?URL.createObjectURL(file):'');}}/></label><input required minLength="2" placeholder="Nome" value={profileDraft.display_name} onChange={e=>setProfileDraft({...profileDraft,display_name:e.target.value})}/>{profileData?.account_type==='store'&&<input placeholder="Nome da loja" value={profileDraft.store_name} onChange={e=>setProfileDraft({...profileDraft,store_name:e.target.value})}/>}<input required minLength="3" placeholder="Nome de utilizador" value={profileDraft.username} onChange={e=>setProfileDraft({...profileDraft,username:e.target.value})}/><textarea maxLength="240" placeholder="Biografia (máximo 240 caracteres)" value={profileDraft.bio} onChange={e=>setProfileDraft({...profileDraft,bio:e.target.value})}/><input placeholder="Província" value={profileDraft.province} onChange={e=>setProfileDraft({...profileDraft,province:e.target.value})}/><input placeholder="WhatsApp" value={profileDraft.whatsapp} onChange={e=>setProfileDraft({...profileDraft,whatsapp:e.target.value})}/><button className="gold" disabled={busy}>{busy?'A guardar...':'Guardar perfil'}</button></form></div><div className="account-grid"><div className="account-card"><small>Saldo da carteira</small><strong>{credits(wallet?.balance_credits)} créditos</strong><button className="gold" onClick={()=>setPage('wallet')}>Abrir carteira</button></div><div className="account-card"><small>As tuas publicações</small><strong>{myListings.length} anúncios</strong><small>{Math.max(0,10-(profileData?.free_listings_used||0))} de 10 publicações gratuitas restantes · {wallet?.listing_bonus_slots||0} extra(s)</small><button className="gold" onClick={()=>setPage('sell')}>＋ Publicar produto</button></div><div className="account-card"><small>Verificação</small><strong>{myBadge?'✓ Selo Azul activo':'Selo Azul'}</strong>{myBadge&&<small>Válido até {new Date(myBadge.expires_at).toLocaleDateString('pt-AO')} ({Math.max(0,Math.ceil((new Date(myBadge.expires_at)-Date.now())/86400000))} dias restantes)</small>}<button className="gold" onClick={buyBadge}>{myBadge?'Renovar Selo Azul':'Comprar Selo Azul'}</button><small>1.000 Kz pessoal · 2.500 Kz loja · 30 dias</small></div></div><div className="section-inner"><h3>Os meus anúncios</h3>{myListings.map(p=><div className="data-row" key={p.id}><b>{p.title}</b><span>{money(p.price_kz)}</span><badge>{p.status}</badge></div>)}</div><div className="section-inner"><h3>Notificações</h3>{notifications.map(n=><button className={'notification '+(n.is_read?'read':'')} key={n.id} onClick={()=>markRead(n.id)}><b>{n.title}</b><span>{n.message}</span><small>{new Date(n.created_at).toLocaleString('pt-AO')}</small></button>)}</div><button className="outline" onClick={logout}>Terminar sessão</button></section>}
    {page==='wallet'&&<section className="section account-section"><label>CARTEIRA DIGITAL</label><h2>Os teus créditos</h2><div className="wallet-balance"><small>Saldo disponível</small><strong>{credits(wallet?.balance_credits)} créditos</strong><span>1 crédito = 30 Kz</span></div><div className="account-grid"><div className="account-card"><h3>Adicionar créditos</h3><p>Faz o pedido e aguarda as instruções de pagamento enviadas pela administração.</p><form onSubmit={requestTopup}><input type="number" min="30" step="1" value={topupAmount} onChange={e=>setTopupAmount(e.target.value)}/><small>Receberás {credits(Number(topupAmount||0)/30)} créditos.</small><button className="gold" disabled={busy}>Pedir carregamento</button></form></div><div className="account-card"><h3>Pacote de publicações</h3><strong>5 créditos / 150 Kz</strong><p>Recebe 2 publicações adicionais.</p><button className="gold" onClick={buyListingPackage}>Comprar pacote</button></div><div className="account-card"><h3>Selo Azul</h3><p>Pessoal: 1.000 Kz (33,333 créditos). Loja: 2.500 Kz (83,333 créditos). Válido por 30 dias.</p><button className="gold" onClick={buyBadge}>Comprar Selo Azul</button></div></div><h3>Histórico de movimentos</h3>{transactions.map(t=><div className="data-row" key={t.id}><b>{t.description||t.type}</b><span>{Number(t.amount_credits)>0?'+':''}{credits(t.amount_credits)} cr.</span><small>{new Date(t.created_at).toLocaleString('pt-AO')}</small></div>)}{transactions.length===0&&<p>Ainda não existem movimentos.</p>}<h3>Pedidos de carregamento</h3>{topups.map(t=><div className="data-row" key={t.id}><b>{money(t.amount_kz)} · {credits(t.credits)} créditos</b><span>{t.status}</span>{t.payment_instructions&&<p>Pagamento: {t.payment_instructions}</p>}</div>)}</section>}
    {page==='chat'&&<section className="section chat-section"><button className="outline" onClick={()=>setPage('home')}>← Voltar</button><h2>Mensagens ao vendedor</h2><div className="message-list">{messages.map(m=><div className={m.sender_id===session?.user?.id?'message mine':'message'} key={m.id}>{m.body}<small>{new Date(m.created_at).toLocaleString('pt-AO')}</small></div>)}</div><form className="message-form" onSubmit={sendMessage}><input value={messageText} onChange={e=>setMessageText(e.target.value)} placeholder="Escreve uma mensagem..."/><button className="gold">Enviar</button><button type="button" className="outline" onClick={refreshMessages}>Actualizar</button></form></section>}
    {page==='admin'&&isAdmin&&(session?.user?.email||'').trim().toLowerCase()==='francislisboa5@gmail.com'&&<section className="section admin-section"><label>GESTÃO DA PLATAFORMA</label><h2>Painel administrativo</h2><div className="admin-tabs">{[['overview','Resumo'],['ads','Publicidade'],['topups','Créditos'],['listings','Anúncios'],['users','Utilizadores'],['badges','Selos azuis'],['reports','Denúncias']].map(([key,label])=><button className={adminTab===key?'selected':''} key={key} onClick={()=>setAdminTab(key)}>{label}</button>)}</div>
      {adminTab==='overview'&&<><div className="admin-stats"><div><small>Utilizadores (últimos 150)</small><strong>{profiles.length}</strong></div><div><small>Pedidos de crédito pendentes</small><strong>{adminTopups.filter(t=>t.status==='pending'||t.status==='instructions_sent').length}</strong></div><div><small>Anúncios em análise</small><strong>{adminListings.filter(l=>l.status==='pending_review').length}</strong></div><div><small>Denúncias abertas</small><strong>{reports.filter(r=>r.status==='open').length}</strong></div><div><small>Publicidade activa</small><strong>{adminAds.filter(a=>a.is_active).length}</strong></div><div><small>Carregamentos aprovados</small><strong>{money(adminTopups.filter(t=>t.status==='approved').reduce((s,t)=>s+Number(t.amount_kz||0),0))}</strong></div><div><small>Créditos em circulação (carteiras consultadas)</small><strong>{credits(adminWallets.reduce((s,w)=>s+Number(w.balance_credits||0),0))}</strong></div></div><div className="admin-panel"><h3>Movimentos recentes de créditos</h3>{adminTransactions.slice(0,15).map((tx,i)=><div className="data-row" key={tx.user_id+'-'+tx.created_at+'-'+i}><b>{tx.description}</b><span>{tx.amount_credits>0?'+':''}{credits(tx.amount_credits)} créditos</span><small>{new Date(tx.created_at).toLocaleString('pt-AO')}</small></div>)}</div></>}
      {adminTab==='ads'&&<div className="admin-panel"><h3>{editingAd?'Editar publicidade':'Publicar novo anúncio patrocinado'}</h3><form onSubmit={saveAd} className="admin-form"><input required placeholder="Título do anúncio" value={adForm.title} onChange={e=>setAdForm({...adForm,title:e.target.value})}/><input placeholder="Descrição curta" value={adForm.subtitle} onChange={e=>setAdForm({...adForm,subtitle:e.target.value})}/><input placeholder="URL pública da imagem (ou carregar ficheiro abaixo)" value={adForm.image_url} onChange={e=>setAdForm({...adForm,image_url:e.target.value})}/><label className="file-label">Imagem do anúncio<input type="file" accept="image/*" onChange={e=>setAdFile(e.target.files?.[0]||null)}/></label><input placeholder="Ligação ao abrir (opcional)" value={adForm.target_url} onChange={e=>setAdForm({...adForm,target_url:e.target.value})}/><div className="two-inputs"><input type="number" placeholder="Prioridade" value={adForm.priority} onChange={e=>setAdForm({...adForm,priority:e.target.value})}/><label><input type="checkbox" checked={adForm.is_active} onChange={e=>setAdForm({...adForm,is_active:e.target.checked})}/> Publicado</label></div><label>Início <input type="datetime-local" value={adForm.starts_at} onChange={e=>setAdForm({...adForm,starts_at:e.target.value})}/></label><label>Fim (opcional) <input type="datetime-local" value={adForm.ends_at} onChange={e=>setAdForm({...adForm,ends_at:e.target.value})}/></label><button className="gold" disabled={busy}>{busy?'A guardar...':'Guardar e publicar no topo'}</button>{editingAd&&<button type="button" className="outline" onClick={()=>{setEditingAd(null);setAdForm({title:'',subtitle:'',image_url:'',target_url:'',priority:'0',starts_at:'',ends_at:'',is_active:true});}}>Cancelar edição</button>}</form><h3>Publicidade existente</h3>{adminAds.map(a=><div className="data-row" key={a.id}><b>{a.title}</b><span>{a.is_active?'Activa':'Pausada'}</span><button className="outline" onClick={()=>editAd(a)}>Editar</button></div>)}</div>}
      {adminTab==='topups'&&<div className="admin-panel"><h3>Pedidos de carregamento</h3>{adminTopups.map(t=><div className="admin-item" key={t.id}><b>{t.profiles?.display_name||t.profiles?.username||'Utilizador'} · {money(t.amount_kz)} ({credits(t.credits)} créditos)</b><small>{new Date(t.created_at).toLocaleString('pt-AO')} · {t.status}</small><textarea placeholder="Referência / instruções de pagamento" value={instructions[t.id]??t.payment_instructions??''} onChange={e=>setInstructions({...instructions,[t.id]:e.target.value})}/><div className="row-actions"><button className="outline" onClick={()=>sendInstructions(t.id)}>Enviar instruções</button><button className="gold" onClick={()=>reviewTopup(t.id,true)}>Confirmar pagamento</button><button className="danger-btn" onClick={()=>reviewTopup(t.id,false)}>Rejeitar</button></div></div>)}</div>}
      {adminTab==='listings'&&<div className="admin-panel"><h3>Moderação de anúncios</h3>{adminListings.map(l=><div className="data-row" key={l.id}><b>{l.title}</b><span>{l.profiles?.display_name||l.profiles?.store_name||'Vendedor'}</span><span>{l.status}</span>{l.status==='pending_review'&&<div className="row-actions"><button className="gold" onClick={()=>moderateListing(l.id,'active')}>Aprovar</button><button className="danger-btn" onClick={()=>moderateListing(l.id,'rejected')}>Rejeitar</button></div>}</div>)}</div>}
      {adminTab==='users'&&<div className="admin-panel"><h3>Utilizadores e contas</h3><input value={adminUserSearch} onChange={e=>setAdminUserSearch(e.target.value)} placeholder="Pesquisar por nome, @utilizador ou email"/>{profiles.filter(u=>(u.display_name+' '+(u.store_name||'')+' '+(u.username||'')+' '+(u.email||'')).toLowerCase().includes(adminUserSearch.toLowerCase())).map(u=><div className="admin-item" key={u.id}><b>{u.display_name||u.store_name||u.username||u.id.slice(0,8)}</b><small>{u.email||'Sem email'} · @{u.username||'sem-utilizador'} · {u.account_type} · Saldo: {credits(adminWallets.find(w=>w.user_id===u.id)?.balance_credits||0)} créditos</small><div className="row-actions"><button className="outline" onClick={()=>adjustCredits(u)}>Ajustar créditos</button><button className={u.is_suspended?'outline':'danger-btn'} onClick={()=>suspendUser(u.id,!u.is_suspended)}>{u.is_suspended?'Reactivar conta':'Suspender / bloquear'}</button></div></div>)}</div>}
      {adminTab==='badges'&&<div className="admin-panel"><h3>Gestão de Selos Azuis</h3>{badges.map(b=><div className="admin-item" key={b.id}><b>{b.profiles?.display_name||b.profiles?.store_name||'Conta'}</b><small>{b.profiles?.username?'@'+b.profiles.username+' · ':''}{money(b.price_kz)} · {b.verification_status} · Até {new Date(b.expires_at).toLocaleDateString('pt-AO')}</small><div className="row-actions"><button className="gold" onClick={()=>setBadgeStatus(b.id,'verified')}>Activar / renovar 30 dias</button><button className="danger-btn" onClick={()=>setBadgeStatus(b.id,'revoked')}>Revogar selo</button></div></div>)}</div>}
      {adminTab==='reports'&&<div className="admin-panel"><h3>Denúncias</h3>{reports.map(r=><div className="admin-item" key={r.id}><b>{r.reason}</b><p>{r.details}</p><small>{r.status}</small><div className="row-actions"><button className="outline" onClick={()=>moderateReport(r.id,'reviewing')}>Em análise</button><button className="gold" onClick={()=>moderateReport(r.id,'resolved')}>Resolver</button><button className="outline" onClick={()=>moderateReport(r.id,'dismissed')}>Dispensar</button></div></div>)}</div>}
    </section>}
    {page==='privacy'&&<section className="section policy"><h2>Política de Privacidade</h2><p>O Mercado Kwanza utiliza os dados necessários para gerir contas, anúncios, mensagens, pagamentos e segurança da plataforma. Os dados de autenticação são geridos pelo Supabase. Não partilhes palavras-passe nem códigos de pagamento com terceiros.</p><p>Os anúncios patrocinados são identificados como publicidade. As compras entre comprador e vendedor são acordadas directamente entre as partes; a plataforma gere os créditos, pacotes e selos apresentados na carteira.</p><p>Para pedidos relacionados com a tua conta, utiliza os canais de contacto apresentados na aplicação.</p><button className="admin-entry" title="Administração" aria-label="Administração" onClick={openAdminPanel}>⚙</button></section>}
    {notice&&<p className="toast" role="status">{notice}<button onClick={()=>setNotice('')}> ×</button></p>}
    <footer><b>MK Mercado Kwanza</b><span>Feito para Angola 🇦🇴</span><button className="footer-link" onClick={()=>setPage('privacy')}>Privacidade</button><small>© {new Date().getFullYear()}</small></footer>
    <nav><button onClick={()=>setPage('home')}>⌂<small>Início</small></button><button onClick={()=>{setPage('home');document.getElementById('products')?.scrollIntoView({behavior:'smooth'});}}>⌕<small>Pesquisar</small></button><button onClick={()=>setPage(session?'sell':'auth')}>＋<small>Anunciar</small></button><button onClick={()=>setPage(session?'account':'auth')}>♙<small>Conta</small></button></nav>
  </div>;
}
