import React, { useMemo, useState } from 'react';
import { FolderOpen, Music, Plus, Search, Trash2 } from 'lucide-react';
import { DeckId } from '../audio/audioEngine';

export interface CrateTrack {
  id: string;
  name: string;
  sizeBytes: number;
  file: File;
  bpm?: number;
  camelot?: string;
}

interface FileManagerCrateProps {
  tracks: CrateTrack[];
  activeDeckATrack?: string;
  activeDeckBTrack?: string;
  onAddFiles: (files: File[]) => void;
  onLoadToDeck: (track: CrateTrack, deck: DeckId) => void;
  onDeleteTrack: (track: CrateTrack) => void;
}

const AUDIO_EXT_RE = /\.(mp3|wav|flac|ogg|m4a|aac|webm)$/i;

export const FileManagerCrate: React.FC<FileManagerCrateProps> = ({
  tracks,
  activeDeckATrack,
  activeDeckBTrack,
  onAddFiles,
  onLoadToDeck,
  onDeleteTrack,
}) => {
  const [search, setSearch] = useState('');
  const [crateFilter, setCrateFilter] = useState<'ALL' | 'MP3' | 'LOSSLESS'>('ALL');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tracks.filter((t) => {
      if (crateFilter === 'MP3' && !/\.mp3$/i.test(t.name)) return false;
      if (crateFilter === 'LOSSLESS' && !/\.(wav|flac)$/i.test(t.name)) return false;
      if (q && !t.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tracks, search, crateFilter]);

  const handleOpenFolder = async () => {
    const anyWin = window as Window & {
      showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
    };
    if (typeof anyWin.showDirectoryPicker !== 'function') {
      return;
    }
    try {
      const dirHandle = await anyWin.showDirectoryPicker();
      const found: File[] = [];
      for await (const entry of (dirHandle as unknown as AsyncIterable<[string, FileSystemHandle]>)) {
        const [, handle] = entry;
        if (handle.kind === 'file' && AUDIO_EXT_RE.test(handle.name)) {
          const file = await (handle as FileSystemFileHandle).getFile();
          found.push(file);
        }
      }
      if (found.length > 0) {
        onAddFiles(found);
      }
    } catch {
      // User cancelled picker
    }
  };

  return (
    <section className="sob-box flex flex-col">
      {/* Crate Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-900/70 px-3 py-2 bg-black">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold tracking-widest text-red-500">CRATE // FILE MANAGER</span>
          <span className="text-[11px] text-zinc-500">({filtered.length} tracks)</span>
          <span className="px-1.5 py-0.5 border border-emerald-700/60 bg-emerald-950/20 text-[9px] text-emerald-400">
            SAVED LOCALLY
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search crate..."
              className="bg-zinc-950 border border-zinc-800 focus:border-red-500 outline-none pl-7 pr-2.5 py-1 text-xs text-white w-48"
            />
          </div>

          <label className="cursor-pointer border border-red-600 bg-red-600/20 hover:bg-red-600 text-white px-2.5 py-1 text-[11px] font-bold uppercase flex items-center gap-1 transition">
            <Plus className="h-3.5 w-3.5" />
            Add Files
            <input
              type="file"
              accept="audio/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const list = e.target.files ? Array.from(e.target.files) : [];
                if (list.length > 0) onAddFiles(list);
              }}
            />
          </label>

          {'showDirectoryPicker' in window && (
            <button
              type="button"
              onClick={() => void handleOpenFolder()}
              className="border border-zinc-700 bg-zinc-950 hover:border-red-500 text-zinc-200 px-2.5 py-1 text-[11px] font-bold uppercase flex items-center gap-1 transition"
            >
              <FolderOpen className="h-3.5 w-3.5 text-red-500" />
              Open Folder
            </button>
          )}
        </div>
      </div>

      {/* Sidebar + Track Table */}
      <div className="grid grid-cols-1 md:grid-cols-[190px_1fr] min-h-[210px] max-h-[260px]">
        {/* Left Crates Sidebar */}
        <aside className="border-r border-red-900/50 bg-black p-2 flex flex-col gap-1 text-[11px]">
          <div className="text-[10px] text-zinc-500 font-bold px-2 py-1">CRATES</div>
          {(
            [
              ['ALL', 'ALL AUDIO'],
              ['MP3', 'MP3 TRACKS'],
              ['LOSSLESS', 'WAV / FLAC'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCrateFilter(id)}
              className={`text-left px-2.5 py-1.5 border transition ${
                crateFilter === id
                  ? 'border-red-600 bg-red-600/20 text-white font-bold'
                  : 'border-transparent text-zinc-400 hover:text-white hover:bg-zinc-950'
              }`}
            >
              {label}
            </button>
          ))}
        </aside>

        {/* Right Track Table */}
        <div className="overflow-y-auto bg-[#030305]">
          {filtered.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center text-xs text-zinc-500 gap-2">
              <Music className="h-6 w-6 text-red-800" />
              <span>Click &quot;Add Files&quot; or &quot;Open Folder&quot; (or drag-and-drop audio anywhere)</span>
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 bg-black border-b border-red-900/60 text-[10px] text-zinc-400 uppercase">
                <tr>
                  <th className="py-1.5 px-3 w-10">#</th>
                  <th className="py-1.5 px-3">Track</th>
                  <th className="py-1.5 px-3 w-20">Size</th>
                  <th className="py-1.5 px-3 w-20">BPM</th>
                  <th className="py-1.5 px-3 w-20">Key</th>
                  <th className="py-1.5 px-3 w-36 text-right">Load Deck</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t, idx) => {
                  const isA = activeDeckATrack === t.name;
                  const isB = activeDeckBTrack === t.name;
                  return (
                    <tr
                      key={t.id}
                      className={`border-b border-zinc-900 hover:bg-red-950/20 transition ${
                        isA || isB ? 'bg-red-950/25' : ''
                      }`}
                    >
                      <td className="py-1.5 px-3 text-zinc-500">{idx + 1}</td>
                      <td className="py-1.5 px-3 font-bold text-zinc-100 truncate max-w-[320px]">
                        {t.name}
                      </td>
                      <td className="py-1.5 px-3 text-zinc-400">
                        {(t.sizeBytes / (1024 * 1024)).toFixed(1)} MB
                      </td>
                      <td className="py-1.5 px-3 text-zinc-500">{t.bpm ? t.bpm.toFixed(1) : '—'}</td>
                      <td className="py-1.5 px-3 text-cyan-400">{t.camelot ?? '—'}</td>
                      <td className="py-1.5 px-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => onLoadToDeck(t, 0)}
                            className={`px-2 py-0.5 text-[10px] font-bold border ${
                              isA
                                ? 'border-red-500 bg-red-600 text-white'
                                : 'border-red-800 text-red-400 hover:bg-red-600 hover:text-white'
                            }`}
                          >
                            LOAD A
                          </button>
                          <button
                            type="button"
                            onClick={() => onLoadToDeck(t, 1)}
                            className={`px-2 py-0.5 text-[10px] font-bold border ${
                              isB
                                ? 'border-cyan-400 bg-cyan-500 text-black'
                                : 'border-cyan-800 text-cyan-400 hover:bg-cyan-500 hover:text-black'
                            }`}
                          >
                            LOAD B
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTrack(t)}
                            className="p-1 border border-zinc-800 text-zinc-500 hover:border-red-600 hover:text-red-400"
                            title="Remove track from saved library"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
};
