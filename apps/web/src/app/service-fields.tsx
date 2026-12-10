import { useEffect, useState } from 'react';
import { apiAssetUrl } from './api-url';
import './service-fields.css';

type InitialService = {
  id?: string;
  nombre?: string;
  descripcion?: string;
  precio?: string;
  duracionMinutos?: number;
  categoria?: string;
  publico?: string;
  imagen?: string;
  imagenAlt?: string;
};
export function ServiceFields({ initial }: { initial: InitialService }) {
  const [category, setCategory] = useState(initial.categoria ?? 'corte');
  const [preview, setPreview] = useState(initial.imagen ?? '');
  const [failed, setFailed] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    setFailed(false);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <>
      <label>
        Nombre
        <input
          name="nombre"
          required
          minLength={2}
          maxLength={100}
          defaultValue={initial.nombre ?? ''}
        />
      </label>
      <label>
        Tipo de servicio
        <select name="categoria" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="corte">Corte</option>
          <option value="barba">Barba</option>
          <option value="coloracion">Coloración</option>
          <option value="tratamiento">Tratamiento</option>
          <option value="paquete">Paquete</option>
          <option value="otro">Otro</option>
        </select>
      </label>
      <label>
        Público del modelo
        <select name="publico" required={category === 'corte'} defaultValue={initial.publico ?? ''}>
          <option value="">Selecciona la categoría del corte</option>
          <option value="caballeros">Caballeros</option>
          <option value="damas">Damas</option>
          <option value="ninos">Niños</option>
        </select>
      </label>
      <label>
        Descripción
        <textarea
          name="descripcion"
          required={category === 'corte'}
          maxLength={1000}
          defaultValue={initial.descripcion ?? ''}
        />
      </label>
      <div className="modules-row">
        <label>
          Precio (S/)
          <input
            name="precio"
            type="number"
            min="0.01"
            max="99999999.99"
            step="0.01"
            required
            defaultValue={initial.precio ?? ''}
          />
        </label>
        <label>
          Duración (min)
          <input
            name="duracionMinutos"
            type="number"
            min="5"
            max="480"
            required
            defaultValue={initial.duracionMinutos ?? 30}
          />
        </label>
      </div>
      <input type="hidden" name="imagen" value={initial.imagen ?? ''} />
      <label>
        Fotografía
        <input
          name="fotografia"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            if (!e.target.files?.length) {
              setPreview(initial.imagen ?? '');
              setFailed(false);
            }
          }}
        />
        <small>
          JPG, PNG o WEBP, máximo 5 MB. Selecciona una fotografía que tengas autorización para
          publicar. Si no seleccionas un archivo, se conserva la fotografía actual o se muestra la
          imagen predeterminada.
        </small>
      </label>
      {preview && !failed && (
        <img
          className="service-photo-preview"
          src={apiAssetUrl(preview)}
          alt="Vista previa de la fotografía del corte"
          onError={() => setFailed(true)}
        />
      )}
      {failed && (
        <p role="status">
          No se pudo cargar la fotografía actual. Selecciona una nueva para reemplazarla.
        </p>
      )}
      <label>
        Texto alternativo
        <input name="imagenAlt" maxLength={255} defaultValue={initial.imagenAlt ?? ''} />
        <small>Describe brevemente el corte de la fotografía.</small>
      </label>
    </>
  );
}
