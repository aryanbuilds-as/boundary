import React, { useRef, useState } from 'react';
import { Upload, X, Loader2 } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';

/**
 * Reusable Cloudinary-backed image upload field with preview and safe validation.
 */
export function ImageUpload({ label = 'Image', value = '', onChange, category = 'general' }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Please select a JPEG, PNG, WebP, or GIF image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.');
      return;
    }

    const formData = new FormData();
    formData.append('image', file);
    formData.append('category', category);

    setUploading(true);
    try {
      const res = await api.post('/uploads/image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      onChange?.(res.data.data.url);
    } catch (err) {
      setError(getErrorMessage(err, 'Image upload failed.'));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-[#211B10]">{label}</label>
      <div className="flex items-center gap-3">
        {value ? (
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-[#E5D8C6] bg-[#FFF2E1]">
            <img src={value} alt={label} className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => onChange?.('')}
              aria-label={`Remove ${label}`}
              className="absolute right-0.5 top-0.5 rounded-full bg-black/70 p-0.5 text-white cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : null}
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={onFile}
          className="hidden"
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg border border-[#E5D8C6] bg-white px-3 py-2 text-xs font-semibold text-[#2A1742] hover:bg-[#FFF2E1] disabled:opacity-50 cursor-pointer"
        >
          {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          <span>{uploading ? 'Uploading...' : value ? 'Replace image' : 'Upload image'}</span>
        </button>
      </div>
      {error && <p className="text-xs text-[#BA1A1A]">{error}</p>}
    </div>
  );
}
