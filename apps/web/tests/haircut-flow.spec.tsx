import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ModulesApp } from '../src/app/modules-app';
import { CustomerLanding } from '../src/app/customer-landing';

const model = {id:'model-id',nombre:'Modelo de prueba aislada',descripcion:'Descripción de prueba',precio:'47.50',duracionMinutos:30,categoria:'corte',publico:'caballeros',imagen:'/services/caballeros.jpg',imagenAlt:'Corte de prueba',activo:true};
const json = (body: unknown) => new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}});
afterEach(()=>{cleanup();localStorage.clear();vi.restoreAllMocks();vi.unstubAllGlobals();window.history.replaceState({},'', '/');});
it('edita un servicio existente con PATCH y mantiene sus campos al cambiar el precio', async()=>{
  window.history.replaceState({},'', '/servicios');
  localStorage.setItem('barbers-token','isolated-token');
  const request = vi.fn(async(path:string,init?:RequestInit)=>path.includes('/perfil')?json({role:'admin'}):init?.method==='PATCH'?json(model):json({items:[model]}));
  vi.stubGlobal('fetch',request);
  render(<ModulesApp/>);
  fireEvent.click(await screen.findByRole('button',{name:'Editar servicio'}));
  expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe(model.nombre);
  expect((screen.getByLabelText('Público del modelo') as HTMLSelectElement).value).toBe('caballeros');
  fireEvent.change(screen.getByLabelText('Precio (S/)'),{target:{value:'49.90'}});
  fireEvent.click(screen.getByRole('button',{name:/Guardar registro/}));
  await waitFor(()=>expect(request.mock.calls.some(([path,init])=>path==='/api/servicios/model-id'&&init?.method==='PATCH')).toBe(true));
  const body = JSON.parse(String(request.mock.calls.find(([,init])=>init?.method==='PATCH')![1]!.body));
  expect(body).toMatchObject({nombre:model.nombre,precio:49.9,publico:'caballeros',imagen:model.imagen,categoria:'corte'});
});
it('preselecciona el modelo real en el formulario existente de reserva', async()=>{
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('fetch',vi.fn(async(path:string)=>json(path.includes('servicios')?[model]:[])));
  render(<CustomerLanding/>);
  fireEvent.click(await screen.findByRole('button',{name:/Reservar este corte/}));
  expect((screen.getByLabelText('Servicio') as HTMLSelectElement).value).toBe(model.id);
  expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  expect(screen.getByRole('button',{name:/Ver horarios/}).hasAttribute('disabled')).toBe(true);
});
it('pide confirmación antes de eliminar y no llama a la API si se cancela', async()=>{
  window.history.replaceState({},'', '/servicios');localStorage.setItem('barbers-token','isolated-token');
  const request=vi.fn(async(path:string,init?:RequestInit)=>path.includes('/perfil')?json({role:'admin'}):init?.method==='DELETE'?json({eliminado:true}):json({items:[model]}));
  vi.stubGlobal('fetch',request);
  const confirm=vi.spyOn(window,'confirm').mockReturnValue(false);
  render(<ModulesApp/>);
  fireEvent.click(await screen.findByRole('button',{name:'Eliminar'}));
  expect(confirm).toHaveBeenCalled();
  expect(request.mock.calls.some(([,init])=>init?.method==='DELETE')).toBe(false);
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole('button',{name:'Eliminar'}));
  await waitFor(()=>expect(request.mock.calls.some(([path,init])=>path==='/api/servicios/model-id'&&init?.method==='DELETE')).toBe(true));
});
it('recepción no ve eliminar y un barbero no ve acciones de gestión', async()=>{
  window.history.replaceState({},'', '/servicios');localStorage.setItem('barbers-token','isolated-token');
  let role='recepcion';
  vi.stubGlobal('fetch',vi.fn(async(path:string)=>path.includes('/perfil')?json({role}):json({items:[model]})));
  const {unmount}=render(<ModulesApp/>);
  expect(await screen.findByRole('button',{name:'Editar servicio'})).toBeTruthy();
  expect(screen.queryByRole('button',{name:'Eliminar'})).toBeNull();
  unmount();role='barbero';render(<ModulesApp/>);
  await screen.findByText(model.nombre);
  expect(screen.queryByRole('button',{name:'Editar servicio'})).toBeNull();
  expect(screen.queryByRole('button',{name:/Agregar corte/})).toBeNull();
});
it('muestra un error de guardado dentro del formulario y conserva los campos', async()=>{
  window.history.replaceState({},'', '/servicios');localStorage.setItem('barbers-token','isolated-token');
  vi.stubGlobal('fetch',vi.fn(async(path:string,init?:RequestInit)=>path.includes('/perfil')?json({role:'admin'}):init?.method==='PATCH'?new Response(JSON.stringify({message:'No se pudo guardar el servicio.'}),{status:500}):json({items:[model]})));
  render(<ModulesApp/>);
  fireEvent.click(await screen.findByRole('button',{name:'Editar servicio'}));
  fireEvent.click(screen.getByRole('button',{name:/Guardar registro/}));
  expect((await screen.findByRole('alert')).textContent).toContain('No se pudo guardar');
  expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe(model.nombre);
});
it('activa y desactiva usando BOOLEAN y recarga el listado', async()=>{
  window.history.replaceState({},'', '/servicios');localStorage.setItem('barbers-token','isolated-token');
  let active=true;
  const request=vi.fn(async(path:string,init?:RequestInit)=>{
    if(path.includes('/perfil'))return json({role:'admin'});
    if(init?.method==='PATCH'){active=JSON.parse(String(init.body)).activo;return json({...model,activo:active});}
    return json({items:[{...model,activo:active}]});
  });
  vi.stubGlobal('fetch',request);render(<ModulesApp/>);
  fireEvent.click(await screen.findByRole('button',{name:'Desactivar'}));
  fireEvent.click(await screen.findByRole('button',{name:'Activar'}));
  await screen.findByRole('button',{name:'Desactivar'});
  const changes=request.mock.calls.filter(([,init])=>init?.method==='PATCH').map(([,init])=>JSON.parse(String(init?.body)).activo);
  expect(changes).toEqual([false,true]);
});
