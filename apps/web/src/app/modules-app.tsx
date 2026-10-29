import { useCallback, useEffect, useState } from 'react';
import './modules.css';
import { ServiceFields } from './service-fields';

type Row = Record<string, any> & { id: string };
type ProfessionalSetting = { type: 'services' | 'hours'; row: Row };
type WorkHour = { diaSemana: number; inicio: string; fin: string };
type Section = 'agenda' | 'clientes' | 'servicios' | 'profesionales' | 'fidelizacion' | 'usuarios' | 'perfil';
const sections: Array<[Section, string]> = [['agenda', 'Agenda'], ['clientes', 'Clientes'], ['servicios', 'Servicios'], ['profesionales', 'Profesionales'], ['fidelizacion', 'Fidelización'], ['usuarios', 'Usuarios y seguridad'], ['perfil', 'Mi perfil']];
const money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };

export function ModulesApp() {
  const section = (sections.some(([key]) => window.location.pathname.startsWith(`/${key}`)) ? sections.find(([key]) => window.location.pathname.startsWith(`/${key}`))![0] : 'agenda') as Section;
  const [token, setToken] = useState(() => localStorage.getItem('barbers-token') ?? '');
  const [profile, setProfile] = useState<Row | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [pendingAppointments, setPendingAppointments] = useState<Row[]>([]);
  const [confirmedAppointments, setConfirmedAppointments] = useState<Row[]>([]);
  const [lookups, setLookups] = useState<Record<string, Row[]>>({});
  const [query, setQuery] = useState('');
  const [date, setDate] = useState(localDate);
  const [notice, setNotice] = useState('');
  const [noticeType, setNoticeType] = useState<'success' | 'error' | 'info'>('info');
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState(!token);
  const [serviceError, setServiceError] = useState('');
  const [appointmentDetail, setAppointmentDetail] = useState<Row | null>(null);
  const [appointmentDetailBusy, setAppointmentDetailBusy] = useState(false);
  const [appointmentDetailError, setAppointmentDetailError] = useState('');
  const canManageServices = ['admin','recepcion'].includes(profile?.role);
  const [editing, setEditing] = useState<Row | null>(null);
  const [professionalSetting, setProfessionalSetting] = useState<ProfessionalSetting | null>(null);
  const [workHours, setWorkHours] = useState<WorkHour[]>([]);
  const call = useCallback(async <T,>(path: string, init: RequestInit = {}, accessToken = token): Promise<T> => {
    const response = await fetch(path, { ...init, headers: { ...(init.headers ?? {}), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) } });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(Array.isArray(result.message) ? result.message.join(' ') : result.message ?? 'No se pudo completar la solicitud.');
    return result as T;
  }, [token]);
  const callAll = useCallback(async (path: string) => {
    const first = await call<{ items: Row[]; paginas: number }>(path);
    const items = [...first.items];
    for (let pagina = 2; pagina <= first.paginas; pagina++) {
      const separator = path.includes('?') ? '&' : '?';
      const next = await call<{ items: Row[] }>(`${path}${separator}pagina=${pagina}`);
      items.push(...next.items);
    }
    return items;
  }, [call]);
  const load = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    try {
      const [who] = await Promise.all([call<Row>('/api/identidad/perfil')]); setProfile(who);
      if (section === 'agenda') {
        const canManageAppointments = ['admin','recepcion'].includes(who.role);
        const [appointments, pending, confirmed, clients, pros, services] = await Promise.all([
          call<{items: Row[]}>(`/api/citas?fecha=${date}&limite=100`),
          canManageAppointments ? callAll('/api/citas?estado=pendiente&soloFuturas=true&limite=100') : Promise.resolve([] as Row[]),
          canManageAppointments ? callAll('/api/citas?estado=confirmada&soloFuturas=true&limite=100') : Promise.resolve([] as Row[]),
          call<{items: Row[]}>('/api/clientes?limite=100'), call<Row[]>('/api/profesionales'), call<{items: Row[]}>('/api/servicios?limite=100'),
        ]);
        setRows(appointments.items); setPendingAppointments(pending); setConfirmedAppointments(confirmed); setLookups({ clientes: clients.items, profesionales: pros, servicios: services.items });
      } else if (section === 'clientes') setRows((await call<{items: Row[]}>(`/api/clientes?q=${encodeURIComponent(query)}&limite=100`)).items);
      else if (section === 'servicios') {
        const first = await call<{items: Row[]; paginas: number}>('/api/servicios?incluirInactivos=true&limite=100');
        const items = [...first.items];
        for (let pagina = 2; pagina <= first.paginas; pagina++) {
          const next = await call<{items: Row[]}>(`/api/servicios?incluirInactivos=true&limite=100&pagina=${pagina}`);
          items.push(...next.items);
        }
        setRows(items);
      }
      else if (section === 'profesionales') { const [staff, services] = await Promise.all([call<Row[]>('/api/profesionales?incluirInactivos=true'), call<{items:Row[]}>('/api/servicios?limite=100')]); setRows(staff); setLookups({servicios:services.items}); }
      else if (section === 'usuarios') setRows([who]);
      else if (section === 'fidelizacion') {
        const [freq, promos] = await Promise.all([call<{items:Row[]}>('/api/fidelizacion/clientes-frecuentes?minVisitas=1&limite=100'), call<Row[]>('/api/fidelizacion/promociones')]);
        setRows([...promos.map(x => ({...x, tipoFila: 'Promoción'})), ...freq.items.map(x => ({...x, tipoFila:'Cliente frecuente'}))]);
      } else setRows([who]);
      setNotice('');
      setNoticeType('info');
      return true;
    } catch (e) { setNotice(e instanceof Error ? e.message : 'No se pudieron cargar los datos.'); setNoticeType('error'); return false; }
    finally { setBusy(false); }
  }, [call, date, query, section, token]);
  useEffect(() => { if (token) void load(); }, [token, section, date]);
  useEffect(() => {
    if (!token || section !== 'agenda') return;
    const refreshWhenActive = () => { if (document.visibilityState === 'visible') void load(); };
    const interval = window.setInterval(refreshWhenActive, 60_000);
    window.addEventListener('focus', refreshWhenActive);
    return () => { window.clearInterval(interval); window.removeEventListener('focus', refreshWhenActive); };
  }, [load, section, token]);

  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); const form = new FormData(event.currentTarget);
    try { const data = await call<{accessToken:string}>('/api/identidad/sesiones', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email:form.get('email'), password:form.get('password')}) }, '');
      localStorage.setItem('barbers-token', data.accessToken); setToken(data.accessToken); setLogin(false); setNotice('');
    } catch(e) { setNotice(e instanceof Error ? e.message : 'No se pudo iniciar sesión.'); setNoticeType('error'); } finally { setBusy(false); }
  };
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!editing) return; const f = new FormData(event.currentTarget); const value = (k:string) => String(f.get(k) ?? '').trim();
    let endpoint = '', payload: Record<string, unknown> = {};
    if (section === 'clientes') { endpoint='/api/clientes'; payload={nombres:value('nombres'), apellidos:value('apellidos'), telefono:value('telefono')||undefined, email:value('email')||undefined, notas:value('notas')||undefined}; }
    if (section === 'servicios') { endpoint='/api/servicios'; payload={nombre:value('nombre'), descripcion:value('descripcion')||null, precio:Number(value('precio')), duracionMinutos:Number(value('duracionMinutos')), categoria:value('categoria'), publico:value('publico')||null, imagen:value('imagen')||null, imagenAlt:value('imagenAlt')||null}; }
    if (section === 'agenda') { endpoint='/api/citas'; payload={clienteId:value('clienteId'), profesionalId:value('profesionalId'), servicioId:value('servicioId'), fechaHora:new Date(`${value('fecha')}T${value('hora')}:00-05:00`).toISOString(), notas:value('notas')||undefined}; }
    if (section === 'fidelizacion') { endpoint='/api/fidelizacion/promociones'; payload={clienteId:value('clienteId'), nombre:value('nombre'), descripcion:value('descripcion')||undefined, tipoDescuento:value('tipoDescuento'), valorDescuento:Number(value('valorDescuento')), validaDesde:value('validaDesde'), validaHasta:value('validaHasta')}; }
    let method = 'POST';
    if (section === 'servicios' && editing.id !== 'new') { endpoint += `/${editing.id}`; method = 'PATCH'; }
    if (section === 'profesionales') {
      const existing = editing.id !== 'new';
      endpoint=existing?`/api/profesionales/${editing.id}`:'/api/profesionales';
      method=existing?'PATCH':'POST';
      payload=existing?{especialidad:value('especialidad')||null,descripcion:value('descripcion')||null,activo:f.get('activo')==='on'}:{usuarioId:value('usuarioId'),especialidad:value('especialidad')||undefined,descripcion:value('descripcion')||undefined};
    }
    if (section === 'usuarios') { endpoint='/api/identidad/usuarios'; payload={fullName:value('fullName'), email:value('email'), password:value('password'), phone:value('phone')||undefined, role:value('role')}; }
    setBusy(true); setServiceError(''); try {
      if (section === 'servicios') {
        if (!canManageServices) throw new Error('Tu cuenta no tiene permiso para gestionar servicios.');
        const photo = f.get('fotografia');
        if (photo instanceof File && photo.size) {
          if (photo.size > 5 * 1024 * 1024) throw new Error('La fotografía no puede superar 5 MB.');
          const upload = new FormData(); upload.append('imagen', photo);
          const uploaded = await call<{imagen:string}>('/api/servicios/imagen', {method:'POST',body:upload});
          payload.imagen = uploaded.imagen;
        }
      }
      const created = await call<Row>(endpoint, {method, headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)}); setEditing(null); await load(); setNotice(section==='usuarios'&&created.id?`Cuenta creada. UUID: ${created.id}`:'Registro guardado correctamente.'); }
    catch(e) {const message=e instanceof Error?e.message:'No se pudo guardar.';setNotice(message);setNoticeType('error');if(section==='servicios')setServiceError(message);} finally {setBusy(false);}
  };
  const openProfessionalSetting = async (type: ProfessionalSetting['type'], row: Row) => {
    setProfessionalSetting({type,row});
    if (type === 'hours') {
      setBusy(true);
      try {
        const current = await call<WorkHour[]>(`/api/profesionales/${row.id}/horarios`);
        setWorkHours(current.map((hour) => ({ diaSemana: hour.diaSemana, inicio: hour.inicio.slice(0,5), fin: hour.fin.slice(0,5) })));
      } catch (e) { setNotice(e instanceof Error ? e.message : 'No se pudieron cargar los horarios.'); setProfessionalSetting(null); }
      finally { setBusy(false); }
    }
  };
  const saveProfessionalSetting = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!professionalSetting) return;
    const { type, row } = professionalSetting;
    const body = type === 'services'
      ? { servicioIds: new FormData(event.currentTarget).getAll('servicioIds').map(String) }
      : { horarios: workHours };
    setBusy(true);
    try {
      await call(`/api/profesionales/${row.id}/${type === 'services' ? 'servicios' : 'horarios'}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      setProfessionalSetting(null); await load(); setNotice(type === 'services' ? 'Servicios del profesional actualizados.' : 'Horario semanal actualizado.');
    } catch (e) { setNotice(e instanceof Error ? e.message : 'No se pudo guardar el cambio.'); }
    finally { setBusy(false); }
  };
  const mutate = async (url:string, method='PATCH', body?:unknown, successMessage='Cambio guardado.') => {
    setBusy(true);
    try {
      await call(url,{method,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
      const refreshed = await load();
      setNotice(refreshed ? successMessage : 'El cambio se guardó, pero no se pudo actualizar la lista. Pulsa Actualizar.');
      setNoticeType(refreshed ? 'success' : 'error');
    } catch(e) { setNotice(e instanceof Error?e.message:'No se pudo guardar el cambio.'); setNoticeType('error'); }
    finally { setBusy(false); }
  };
  const updateAppointment = (row: Row, action: 'confirmar' | 'cancelar') => {
    if (action === 'confirmar') {
      void mutate(`/api/citas/${row.id}/confirmar`, 'PATCH', undefined, 'Cita confirmada.');
      return;
    }
    const pending = row.estado === 'pendiente';
    const actionLabel = pending ? 'rechazar esta solicitud' : 'cancelar esta cita';
    if (!window.confirm(`¿Confirmas que deseas ${actionLabel}?`)) return;
    void mutate(
      `/api/citas/${row.id}/cancelar`,
      'PATCH',
      { motivo: pending ? 'Solicitud rechazada desde administración' : 'Cancelada desde administración' },
      pending ? 'Solicitud rechazada y cita cancelada.' : 'Cita cancelada.',
    );
  };
  const viewAppointment = async (row: Row) => {
    setAppointmentDetail(row);
    setAppointmentDetailError('');
    setAppointmentDetailBusy(true);
    try { setAppointmentDetail(await call<Row>(`/api/citas/${row.id}`)); }
    catch (e) { setAppointmentDetailError(e instanceof Error ? e.message : 'No se pudieron cargar los detalles de la cita.'); }
    finally { setAppointmentDetailBusy(false); }
  };
  const heading: Record<Section,string> = {agenda:'Agenda de citas', clientes:'Directorio de clientes', servicios:'Catálogo de servicios', profesionales:'Equipo profesional', fidelizacion:'Fidelización', usuarios:'Usuarios y seguridad', perfil:'Mi perfil'};
  const cols: Record<Section,string[]> = {agenda:['fechaHora','cliente','profesional','servicio','estado','detalle'], clientes:['nombres','apellidos','telefono','email','creadoEn'], servicios:['nombre','categoria','publico','duracionMinutos','precio','activo','publicacion'], profesionales:['nombre','especialidad','descripcion','activo'], fidelizacion:['tipoFila','nombre','visitas','valorDescuento','validaHasta'], usuarios:['fullName','email','role'], perfil:['fullName','email','role']};
  const label = (key:string) => ({publicacion:'Publicación del corte',fechaHora:'Fecha y hora',nombres:'Nombres',apellidos:'Apellidos',telefono:'Teléfono',email:'Correo',creadoEn:'Registrado',duracionMinutos:'Duración (min)',activo:'Estado',role:'Rol',tipoFila:'Registro',validaHasta:'Válida hasta',valorDescuento:'Descuento',detalle:'Detalle'}[key] ?? key.charAt(0).toUpperCase()+key.slice(1));
  const display = (row:Row,key:string) => {
    const val = row[key];
    if (key === 'detalle') return <button type="button" onClick={() => void viewAppointment(row)}>Ver detalles</button>;
    if(key==='publicacion')return row.categoria!=='corte'?'—':!row.activo?'Inactivo':row.publico?(row.imagen?'Publicado':'Publicado con imagen predeterminada'):'Pendiente de clasificar';
    if (key==='cliente') return `${row.cliente?.nombres??''} ${row.cliente?.apellidos??''}`.trim()||'—';
    if (key==='profesional') return row.profesional?.nombre??row.usuario?.fullName??row.usuario?.email??'—';
    if (key==='servicio') return row.servicio?.nombre??row.nombreServicio??'—';
    if (key==='fechaHora'||key==='creadoEn'||key==='validaHasta') return val?new Date(val).toLocaleString('es-PE'):'—';
    if (key==='precio') return money.format(Number(val));
    if(key==='publico')return ({caballeros:'Caballeros',damas:'Damas',ninos:'Niños'} as Record<string,string>)[String(val)]??'Sin clasificar';
    if(key==='activo') return val===false?'Inactivo':'Activo';
    if(key==='role') return String(val??'').replaceAll('_',' ');
    if(key==='nombre'&&row.usuario?.fullName)return row.usuario.fullName;
    return typeof val==='object'?'—':String(val??'—');
  };
  const appointmentDateTime = (value?: string) => {
    if (!value) return 'Fecha por confirmar';
    const dateTime = new Date(value);
    return `${dateTime.toLocaleDateString('es-PE', { dateStyle: 'medium' })} · ${dateTime.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}`;
  };
  const appointmentHasPassed = (row: Row) => Boolean(row.fechaHora && new Date(row.fechaHora).getTime() <= Date.now());

  return <div className="modules-shell"><aside className="modules-side"><a className="modules-brand" href="/admin"><b>B.</b> BARBERS CAMILA</a><small>GESTIÓN DEL NEGOCIO</small><nav>{sections.map(([key,name])=><a className={section===key?'selected':''} href={`/${key}`} key={key}>{name}<span>›</span></a>)}<a href="/ventas">Ventas<span>›</span></a><a href="/reportes">Reportes<span>›</span></a><a href="/admin">Inventario<span>›</span></a></nav><footer>{profile?.nombres ?? profile?.email ?? 'Cuenta'}<button onClick={()=>{localStorage.removeItem('barbers-token');setToken('');setProfile(null);setRows([]);setLogin(true);}}>Cerrar sesión</button></footer></aside>
    <main className="modules-main"><header><span>Barbers Camila <b>/</b> {heading[section]}</span><button onClick={()=>void load()} disabled={busy||!token}>↻ Actualizar</button></header><section className="modules-content"><div className="modules-title"><div><small>ADMINISTRACIÓN</small><h1>{heading[section]}</h1><p>Consulta y gestiona la información de tu barbería.</p></div>{['agenda','clientes','servicios','fidelizacion','profesionales','usuarios'].includes(section)&&(section!=='servicios'||canManageServices)&&<button className="modules-primary" onClick={()=>{if(!token){setLogin(true);return;}setServiceError('');setEditing({id:'new'});}} disabled={busy}>{section==='servicios'?'＋ Agregar corte':'＋ Nuevo registro'}</button>}</div>
    {section==='servicios'&&token&&<div className="modules-preview"><span>Los cortes activos con público aparecen en el catálogo público. Sin fotografía se muestra una imagen predeterminada. Edita un servicio para subir su fotografía. La eliminación requiere rol Administrador y no permite borrar historial.</span><a className="catalog-admin-link" href="/catalogo-cortes">Ver catálogo público →</a></div>}{!token&&<div className="modules-preview"><b>Conecta tu cuenta para gestionar este módulo.</b><button onClick={()=>setLogin(true)}>Iniciar sesión →</button></div>}{section==='usuarios'&&token&&<div className="modules-preview"><b>La API no expone una lista de usuarios.</b><span>Desde aquí puedes consultar tu perfil y crear cuentas nuevas.</span></div>}{section==='profesionales'&&token&&<div className="modules-preview"><span>Para crear un profesional, primero crea una cuenta con rol Barbero en Usuarios y seguridad.</span><a href="/usuarios">Ir a usuarios →</a></div>}{notice&&<div className={`modules-notice modules-notice-${noticeType}`} role={noticeType==='error'?'alert':'status'}>{notice}<button aria-label="Cerrar mensaje" onClick={()=>setNotice('')}>×</button></div>}
    {section==='agenda'&&<div className="modules-filters"><label>Fecha<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label></div>}
    {section==='agenda'&&['admin','recepcion'].includes(profile?.role)&&<>
      <section className="modules-pending" aria-labelledby="pending-appointments-heading">
        <div className="modules-pending-heading"><div><small>SOLICITUDES ACTUALES</small><h2 id="pending-appointments-heading">Citas pendientes</h2><p>Solo muestra citas cuya hora todavía no ha pasado. Se actualiza al entrar, al volver a esta pestaña y cada minuto.</p></div><span>{pendingAppointments.length}</span></div>
        {pendingAppointments.length===0?<p className="modules-pending-empty">No hay solicitudes pendientes vigentes.</p>:<div className="modules-pending-list">{pendingAppointments.map(row=><article className="modules-pending-card" key={row.id}><div className="modules-pending-details"><b>{`${row.cliente?.nombres??''} ${row.cliente?.apellidos??''}`.trim()||'Cliente'}</b><span>{row.servicio?.nombre??row.nombreServicio??'Servicio pendiente'}</span><small>{row.profesional?.nombre??row.nombreProfesional??'Profesional'} · {appointmentDateTime(row.fechaHora)}</small><em>PENDIENTE</em></div><div className="modules-pending-actions"><button type="button" onClick={()=>void viewAppointment(row)}>Ver detalles</button><button type="button" className="modules-reject" disabled={busy} onClick={()=>updateAppointment(row,'cancelar')}>Rechazar solicitud</button><button type="button" className="modules-primary" disabled={busy} onClick={()=>updateAppointment(row,'confirmar')}>Confirmar cita</button></div></article>)}</div>}
      </section>
      <section className="modules-pending modules-confirmed" aria-labelledby="confirmed-appointments-heading">
        <div className="modules-pending-heading"><div><small>PRÓXIMAS ATENCIONES</small><h2 id="confirmed-appointments-heading">Citas confirmadas</h2><p>Ordenadas por fecha y hora próxima. Las citas vencidas permanecen en el historial de la agenda.</p></div><span>{confirmedAppointments.length}</span></div>
        {confirmedAppointments.length===0?<p className="modules-pending-empty">No hay citas confirmadas próximas.</p>:<div className="modules-pending-list">{confirmedAppointments.map(row=><article className="modules-pending-card" key={row.id}><div className="modules-pending-details"><b>{`${row.cliente?.nombres??''} ${row.cliente?.apellidos??''}`.trim()||'Cliente'}</b><span>{row.servicio?.nombre??row.nombreServicio??'Servicio pendiente'}</span><small>{row.profesional?.nombre??row.nombreProfesional??'Profesional'} · {appointmentDateTime(row.fechaHora)}</small><em className="modules-confirmed-status">CONFIRMADA</em></div><div className="modules-pending-actions"><button type="button" onClick={()=>void viewAppointment(row)}>Ver detalles</button><button type="button" className="modules-reject" disabled={busy} onClick={()=>updateAppointment(row,'cancelar')}>Cancelar cita</button></div></article>)}</div>}
      </section>
    </>}
    {section==='clientes'&&<div className="modules-filters"><label>Buscar cliente<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nombre, teléfono o correo"/></label><button onClick={()=>void load()}>Buscar</button></div>}
    {busy&&<div className="modules-loading">Cargando…</div>}{token&&<div className="modules-table-wrap"><table><thead><tr>{(cols[section]??[]).map(k=><th key={k}>{label(k)}</th>)}<th>Acciones</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}>{(cols[section]??[]).map(k=><td key={k}>{display(row,k)}</td>)}<td className="modules-actions">{section==='agenda'&&['admin','recepcion'].includes(profile?.role)&&row.estado==='pendiente'&&!appointmentHasPassed(row)&&<button onClick={()=>updateAppointment(row,'confirmar')}>Confirmar</button>}{section==='agenda'&&['admin','recepcion'].includes(profile?.role)&&['pendiente','confirmada'].includes(row.estado)&&!appointmentHasPassed(row)&&<button onClick={()=>updateAppointment(row,'cancelar')}>{row.estado==='pendiente'?'Rechazar':'Cancelar'}</button>}{section==='agenda'&&row.estado==='pendiente'&&appointmentHasPassed(row)&&<span>Solicitud vencida · historial</span>}{section==='agenda'&&['admin','recepcion','barbero'].includes(profile?.role)&&row.estado==='confirmada'&&<button onClick={()=>void mutate(`/api/citas/${row.id}/finalizar`)}>Finalizar</button>}{section==='clientes'&&['admin','recepcion'].includes(profile?.role)&&<button onClick={()=>void mutate(`/api/clientes/${row.id}`,'PATCH',{notas:window.prompt('Notas del cliente',row.notas??'')??row.notas})}>Editar notas</button>}{section==='servicios'&&['admin','recepcion'].includes(profile?.role)&&<button disabled={busy} onClick={()=>{setServiceError('');setEditing({...row});}}>Editar servicio</button>}{section==='servicios'&&['admin','recepcion'].includes(profile?.role)&&<button disabled={busy} onClick={()=>void mutate(`/api/servicios/${row.id}`,'PATCH',{activo:!row.activo})}>{row.activo?'Desactivar':'Activar'}</button>}{section==='servicios'&&profile?.role==='admin'&&<button disabled={busy} onClick={()=>{if(window.confirm(`¿Eliminar el servicio «${row.nombre}»? Esta acción es permanente. Si tiene citas o ventas, debes desactivarlo.`))void mutate(`/api/servicios/${row.id}`,'DELETE');}}>Eliminar</button>}{section==='profesionales'&&['admin','recepcion'].includes(profile?.role)&&<><button onClick={()=>setEditing({...row})}>Editar profesional</button><button onClick={()=>openProfessionalSetting('services',row)}>Asignar servicios</button><button onClick={()=>void openProfessionalSetting('hours',row)}>Configurar horarios</button></>}{section==='fidelizacion'&&row.tipoFila==='Cliente frecuente'&&['admin','recepcion'].includes(profile?.role)&&<button onClick={()=>{setEditing({id:'new',clienteId:row.id});}}>Crear promoción</button>}</td></tr>)}</tbody></table>{rows.length===0&&!busy&&<div className="modules-empty">No hay registros para mostrar.</div>}</div>}
    {section==='perfil'&&profile&&<form className="modules-profile" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void mutate('/api/identidad/perfil','PATCH',{fullName:f.get('fullName'),phone:f.get('phone')});}}><label>Correo<input value={profile.email??''} disabled/></label><label>Nombre completo<input name="fullName" defaultValue={profile.fullName??''}/></label><label>Teléfono<input name="phone" defaultValue={profile.phone??''}/></label><button className="modules-primary">Guardar cambios</button></form>}
    </section></main>
    {appointmentDetail&&<div className="modules-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget){setAppointmentDetail(null);setAppointmentDetailError('');}}}><section className="modules-form modules-appointment-detail" role="dialog" aria-modal="true" aria-labelledby="appointment-detail-title" aria-busy={appointmentDetailBusy}><button type="button" className="modules-close" aria-label="Cerrar detalles" onClick={()=>{setAppointmentDetail(null);setAppointmentDetailError('');}}>×</button><small>AGENDA / CITA</small><h2 id="appointment-detail-title">Detalles de la cita</h2>{appointmentDetailBusy&&<p role="status">Cargando detalles…</p>}{appointmentDetailError&&<p role="alert">{appointmentDetailError}</p>}<div className="modules-appointment-detail-grid"><div><b>Cliente</b><span>{`${appointmentDetail.cliente?.nombres??''} ${appointmentDetail.cliente?.apellidos??''}`.trim()||'—'}</span></div><div><b>Servicio</b><span>{appointmentDetail.servicio?.nombre??appointmentDetail.nombreServicio??'—'}</span></div><div><b>Profesional</b><span>{appointmentDetail.profesional?.nombre??appointmentDetail.nombreProfesional??'—'}</span></div><div><b>Fecha y hora</b><span>{appointmentDetail.fechaHora?new Date(appointmentDetail.fechaHora).toLocaleString('es-PE',{dateStyle:'medium',timeStyle:'short'}):'—'}</span></div><div><b>Estado</b><span>{appointmentDetail.estado??'—'}</span></div><div><b>Duración</b><span>{appointmentDetail.duracionMinutos?`${appointmentDetail.duracionMinutos} min`:'—'}</span></div><div><b>Precio</b><span>{appointmentDetail.precio!=null?money.format(Number(appointmentDetail.precio)):'—'}</span></div><div><b>Notas</b><span>{appointmentDetail.notas||'Sin notas'}</span></div>{appointmentDetail.motivoCancelacion&&<div><b>Motivo de cancelación</b><span>{appointmentDetail.motivoCancelacion}</span></div>}</div><button type="button" className="modules-primary" onClick={()=>{setAppointmentDetail(null);setAppointmentDetailError('');}}>Cerrar detalles</button></section></div>}
    {editing&&<div className="modules-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setEditing(null);}}><form className="modules-form" aria-busy={busy} onSubmit={submit}><button type="button" className="modules-close" onClick={()=>setEditing(null)}>×</button><small>{heading[section].toUpperCase()}</small><h2>{section==='fidelizacion'?'Nueva promoción':section==='agenda'?'Agendar cita':section==='servicios'?(editing.id!=='new'?'Editar servicio':'Agregar corte o servicio'):section==='profesionales'&&editing.id!=='new'?'Editar profesional':`Nuevo ${section==='clientes'?'cliente':section==='profesionales'?'profesional':'servicio'}`}</h2>
      {section==='clientes'&&<><label>Nombres<input name="nombres" required minLength={2}/></label><label>Apellidos<input name="apellidos" required minLength={2}/></label><label>Teléfono<input name="telefono" placeholder="+51 999 999 999"/></label><label>Correo<input name="email" type="email"/></label><label>Notas<textarea name="notas"/></label></>}
      {section==='servicios'&&<><ServiceFields key={editing.id} initial={editing}/>{serviceError&&<p className="service-form-error" role="alert">{serviceError}</p>}</>}
      {section==='agenda'&&<><label>Cliente<select name="clienteId" required><option value="">Selecciona cliente</option>{lookups.clientes?.map(x=><option key={x.id} value={x.id}>{x.nombres} {x.apellidos}</option>)}</select></label><label>Profesional<select name="profesionalId" required><option value="">Selecciona profesional</option>{lookups.profesionales?.map(x=><option key={x.id} value={x.id}>{x.usuario?.nombres??x.nombres??x.id}</option>)}</select></label><label>Servicio<select name="servicioId" required><option value="">Selecciona servicio</option>{lookups.servicios?.map(x=><option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label><div className="modules-row"><label>Fecha<input name="fecha" type="date" defaultValue={date} required/></label><label>Hora<input name="hora" type="time" required/></label></div><label>Notas<textarea name="notas"/></label></>}
      {section==='fidelizacion'&&<><label>Cliente<select name="clienteId" defaultValue={editing.clienteId??''} required><option value="">Selecciona cliente</option>{(lookups.clientes??rows.filter(x=>x.tipoFila==='Cliente frecuente')).map(x=><option key={x.id} value={x.id}>{x.nombres} {x.apellidos}</option>)}</select></label><label>Nombre<input name="nombre" required/></label><label>Descripción<input name="descripcion"/></label><div className="modules-row"><label>Tipo<select name="tipoDescuento"><option value="porcentaje">Porcentaje</option><option value="monto_fijo">Monto fijo</option></select></label><label>Valor<input name="valorDescuento" type="number" min="0.01" step="0.01" required/></label></div><div className="modules-row"><label>Desde<input name="validaDesde" type="date" required defaultValue={date}/></label><label>Hasta<input name="validaHasta" type="date" required/></label></div></>}
      {section==='profesionales'&&<>{editing.id==='new'&&<label>UUID de cuenta Barbero<input name="usuarioId" required placeholder="Se obtiene al crear su cuenta"/></label>}<label>Especialidad<input name="especialidad" defaultValue={editing.especialidad??''}/></label><label>Descripción<textarea name="descripcion" defaultValue={editing.descripcion??''}/></label>{editing.id!=='new'&&<label className="modules-check"><input name="activo" type="checkbox" defaultChecked={editing.activo!==false}/> Perfil activo y disponible para citas</label>}</>}
      {section==='usuarios'&&<><label>Nombre completo<input name="fullName" required minLength={2}/></label><label>Correo electrónico<input name="email" type="email" required/></label><label>Contraseña inicial<input name="password" type="password" required minLength={12}/><small>Mínimo 12 caracteres</small></label><label>Teléfono<input name="phone"/></label><label>Rol<select name="role"><option value="recepcion">Recepción</option><option value="barbero">Barbero</option><option value="admin">Administrador</option></select></label></>}
      <button className="modules-primary" disabled={busy}>{busy?'Guardando…':'Guardar registro →'}</button></form></div>}
    {professionalSetting&&<div className="modules-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setProfessionalSetting(null);}}><form className="modules-form professional-settings" onSubmit={saveProfessionalSetting}><button type="button" className="modules-close" onClick={()=>setProfessionalSetting(null)}>×</button><small>PROFESIONALES</small><h2>{professionalSetting.type==='services'?'Servicios asignados':'Horario semanal'}</h2><p>{professionalSetting.row.usuario?.fullName??professionalSetting.row.usuario?.email??'Profesional'}</p>{professionalSetting.type==='services'?<div className="professional-service-list">{(lookups.servicios??[]).map(service=><label key={service.id} className="modules-check"><input type="checkbox" name="servicioIds" value={service.id} defaultChecked={(professionalSetting.row.servicios??[]).some((item:Row)=>item.id===service.id)}/><span>{service.nombre}<small>{service.duracionMinutos} min · {money.format(Number(service.precio))}</small></span></label>)}{!lookups.servicios?.length&&<span className="modules-hint">Primero registra servicios activos en el módulo Servicios.</span>}</div>:<><div className="professional-hours-list">{workHours.map((hour,index)=><div className="professional-hour-row" key={`${index}-${hour.diaSemana}`}><label>Día<select value={hour.diaSemana} onChange={e=>setWorkHours(current=>current.map((item,i)=>i===index?{...item,diaSemana:Number(e.target.value)}:item))}>{['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'].map((day,value)=><option key={day} value={value}>{day}</option>)}</select></label><label>Desde<input type="time" value={hour.inicio} required onChange={e=>setWorkHours(current=>current.map((item,i)=>i===index?{...item,inicio:e.target.value}:item))}/></label><label>Hasta<input type="time" value={hour.fin} required onChange={e=>setWorkHours(current=>current.map((item,i)=>i===index?{...item,fin:e.target.value}:item))}/></label><button type="button" className="modules-remove-hour" aria-label="Quitar horario" onClick={()=>setWorkHours(current=>current.filter((_,i)=>i!==index))}>×</button></div>)}</div><button type="button" className="modules-add-hour" onClick={()=>setWorkHours(current=>[...current,{diaSemana:1,inicio:'09:00',fin:'18:00'}])}>＋ Agregar horario</button><span className="modules-hint">Al guardar, estos horarios reemplazarán la semana actual. Puedes agregar más de un turno por día.</span></> }<button className="modules-primary" disabled={busy}>{busy?'Guardando…':'Guardar cambios →'}</button></form></div>}
    {login&&<div className="modules-backdrop"><form className="modules-form" onSubmit={signIn}><button type="button" className="modules-close" onClick={()=>setLogin(false)}>×</button><small>BARBERS CAMILA</small><h2>Iniciar sesión</h2><p>Ingresa para consultar y gestionar los datos reales.</p><label>Correo electrónico<input name="email" type="email" required/></label><label>Contraseña<input name="password" type="password" required/></label><button className="modules-primary" disabled={busy}>{busy?'Conectando…':'Conectar cuenta →'}</button></form></div>}
  </div>;
}
