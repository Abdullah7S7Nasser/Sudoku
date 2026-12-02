import { useEffect, useState } from 'react';
import { RotateCw, ScanLine } from 'lucide-react';
import { findImageBoard, openImage, readImageDigits, type Bounds } from './image-reader';
import { errorMessage } from './ui';

export default function ImageImport({ onRead }: { onRead: (values: number[], uncertain: number) => void }) {
  const [file, setFile] = useState<File>();
  const [surface, setSurface] = useState<HTMLCanvasElement>();
  const [bounds, setBounds] = useState<Bounds>();
  const [rotation, setRotation] = useState(0);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [preview, setPreview] = useState('');

  useEffect(() => {
    if (!file) return;
    let active = true;
    setSurface(undefined);
    setError('');
    void openImage(file, rotation).then(image => {
      if (!active) return;
      setSurface(image);
      setBounds(findImageBoard(image));
      setPreview(image.toDataURL('image/jpeg', .78));
    }).catch(error => { if (active) setError(errorMessage(error)); });
    return () => { active = false; };
  }, [file, rotation]);

  function scan() {
    if (!surface || !bounds) return;
    setReading(true);
    setError('');
    setTimeout(() => {
      try {
        const result = readImageDigits(surface, bounds);
        onRead(result.values, result.uncertain);
      } catch (error) { setError(errorMessage(error)); }
      finally { setReading(false); }
    }, 0);
  }

  return <section className="image-import">
    <p>Use a clear, straight-on image. Adjust the crop to the grid and review the recognized digits before loading.</p>
    <label className="constructor-field">Image file<input type="file" accept="image/png,image/jpeg,image/webp,image/bmp,image/gif" onChange={event => {
      const selected = event.target.files?.[0];
      if (selected) { setRotation(0); setFile(selected); }
    }} /></label>
    {surface && bounds && <>
      <div className="image-preview">
        <img src={preview} alt="Selected Sudoku image" />
        <div className="image-crop" style={{ left: bounds.x * 100 + '%', top: bounds.y * 100 + '%', width: bounds.width * 100 + '%', height: bounds.height * 100 + '%' }} />
      </div>
      <div className="image-crop-fields">
        {(['x', 'y', 'width', 'height'] as const).map(field => <label key={field}>
          {{ x: 'Left', y: 'Top', width: 'Width', height: 'Height' }[field]}
          <input type="range" min={field === 'width' || field === 'height' ? 10 : 0}
            max={Math.max(0, Math.floor((1 - ({ x: bounds.width, y: bounds.height, width: bounds.x, height: bounds.y }[field])) * 100))}
            value={Math.round(bounds[field] * 100)} onChange={event => setBounds({ ...bounds, [field]: Number(event.target.value) / 100 })} />
        </label>)}
      </div>
      <div className="utility-actions">
        <button className="text-button" onClick={() => setRotation((rotation + 90) % 360)}><RotateCw size={16} /> Rotate image</button>
        <button className="button primary" disabled={reading} onClick={scan}><ScanLine size={17} />{reading ? 'Reading…' : 'Read digits'}</button>
      </div>
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
