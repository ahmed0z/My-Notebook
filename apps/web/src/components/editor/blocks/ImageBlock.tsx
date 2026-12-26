import React, { useState, useRef } from 'react';
import { ImageBlockContent } from '@notebook/shared';
import { ApiClient } from '../../../api/client';
import { Image as ImageIcon, Upload, Trash2, Loader2, RefreshCw, AlertCircle } from 'lucide-react';

export interface ImageBlockProps {
  content: ImageBlockContent;
  onChange: (updated: ImageBlockContent) => void;
  onDelete?: () => void;
}

export const ImageBlock: React.FC<ImageBlockProps> = ({ content, onChange, onDelete }) => {
  const { url = '', caption = '' } = content || {};
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Please select a valid image file');
      return;
    }

    try {
      setIsUploading(true);
      setErrorMessage(null);
      const res = await ApiClient.uploadImage(file);
      onChange({
        ...(content || {}),
        url: res.url,
      });
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to upload image');
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleUpload(file);
    }
    // reset input value so re-selecting the same file fires change
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleUpload(file);
    }
  };

  const handleUrlSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    onChange({
      ...(content || {}),
      url: trimmed,
    });
    setUrlInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleUrlSubmit();
    }
  };

  const handleClearImage = () => {
    onChange({
      ...(content || {}),
      url: '',
    });
  };

  // 1. Upload / Empty state
  if (!url) {
    return (
      <div className="w-full my-0.5">
        <div
          data-testid="image-dropzone"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-[14px] transition-all ${
            isDragging
              ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]'
              : 'border-[var(--border)] bg-[var(--subtle)] hover:border-[var(--field-line)]'
          }`}
        >
          <input
            type="file"
            ref={fileInputRef}
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
            data-testid="image-file-input"
          />

          {isUploading ? (
            <div className="flex flex-col items-center gap-2 py-4 text-notebook-muted">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
              <p className="text-xs font-medium">Uploading image...</p>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center space-y-3 w-full max-w-sm">
              <div className="p-3 bg-notebook-soft rounded-full text-notebook-muted">
                <ImageIcon className="w-6 h-6" />
              </div>

              <div>
                <p className="text-sm font-medium text-notebook-ink">
                  Drag & drop an image here, or{' '}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[var(--accent)] font-semibold underline underline-offset-2 hover:opacity-80"
                  >
                    browse
                  </button>
                </p>
                <p className="text-[11px] text-notebook-muted mt-0.5">
                  PNG, JPG, GIF, WebP, SVG up to 10MB
                </p>
              </div>

              {/* Or paste URL */}
              <div className="w-full flex items-center gap-2 pt-1">
                <input
                  type="text"
                  placeholder="Paste image URL..."
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  className="flex-1 px-3 py-1.5 text-xs bg-[var(--surface)] border border-[var(--border)] rounded-[8px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30 focus:border-[var(--field-line)]"
                />
                <button
                  type="button"
                  onClick={() => handleUrlSubmit()}
                  disabled={!urlInput.trim()}
                  className="px-3 py-1.5 text-xs font-medium bg-[var(--inverse)] text-[var(--on-inverse)] rounded-[8px] hover:opacity-90 disabled:opacity-40 transition"
                >
                  Add Image
                </button>
              </div>

              {errorMessage && (
                <div className="flex items-center gap-1.5 text-xs text-[var(--danger)] pt-1">
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. Image Loaded state
  return (
    <div className="group/image w-full my-0.5 flex flex-col items-start">
      {/* Image Preview + Floating Toolbar anchored to image bounds */}
      <div className="relative inline-flex max-w-fit overflow-hidden rounded-[12px] bg-[var(--subtle)] border border-[var(--border)]">
        {/* Floating Toolbar Controls */}
        <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover/image:opacity-100 transition-opacity bg-[var(--inverse)] px-1.5 py-1 rounded-[8px] text-[var(--on-inverse)] z-10">
          <button
            type="button"
            onClick={handleClearImage}
            title="Replace image"
            aria-label="Replace image"
            className="p-1 hover:opacity-75 rounded text-xs transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              title="Delete image block"
              aria-label="Delete image block"
              className="p-1 hover:bg-[var(--danger)] hover:text-[var(--on-danger)] rounded text-xs transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <img
          src={url}
          alt={caption || 'Note image'}
          className="max-h-[500px] w-auto max-w-full object-contain rounded-xl"
          loading="lazy"
        />
      </div>

      {/* Caption Input */}
      <div className="w-full max-w-lg mt-1.5">
        <input
          type="text"
          placeholder="Add a caption..."
          aria-label="Image caption"
          value={caption}
          onChange={(e) => onChange({ ...(content || {}), caption: e.target.value })}
          className="w-full text-left text-xs text-notebook-muted bg-transparent border-b border-transparent hover:border-notebook-line focus:border-[var(--accent)] focus:outline-none py-1 placeholder:text-notebook-muted transition-colors"
        />
      </div>
    </div>
  );
};
