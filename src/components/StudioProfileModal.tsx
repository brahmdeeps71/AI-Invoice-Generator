import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api, ApiError } from '../lib/api.ts';
import type { OwnerProfile } from '../shared/types.ts';

interface StudioProfileModalProps {
  owner: OwnerProfile;
  onClose: () => void;
  onSaved: (updated: OwnerProfile) => void;
}

export function StudioProfileModal({ owner, onClose, onSaved }: StudioProfileModalProps) {
  const [name, setName] = useState(owner.name);
  const [studioName, setStudioName] = useState(owner.studio_name);
  const [email, setEmail] = useState(owner.email);
  const [phone, setPhone] = useState(owner.phone);
  const [address, setAddress] = useState(owner.address);
  const [upiId, setUpiId] = useState(owner.upi_id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const res = await api.updateCurrentOwner({
        name,
        studio_name: studioName,
        email,
        phone,
        address,
        upi_id: upiId,
      });
      onSaved(res.owner);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update studio details.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-modal-title"
    >
      <div className="w-full max-w-lg bg-[#18202A] border border-[#263241] rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-[#263241] pb-4">
          <div>
            <h2 id="studio-modal-title" className="text-base font-semibold text-slate-100">
              Freelancer / Studio Header
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Printed at the top of your invoice PDFs and payment instructions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-md"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="px-3.5 py-2.5 text-xs text-red-300 bg-red-950/50 border border-red-800/60 rounded-lg">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Your Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 focus:outline-none focus:border-[#10B981]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Studio / Header Title</label>
              <input
                type="text"
                value={studioName}
                onChange={(e) => setStudioName(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 focus:outline-none focus:border-[#10B981]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 focus:outline-none focus:border-[#10B981]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 focus:outline-none focus:border-[#10B981]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">UPI ID (Optional)</label>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="name@bank"
              className="w-full px-3 py-2 text-sm bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 tabular-mono focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-slate-100 border border-[#263241] rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-[#0F1419] bg-[#10B981] rounded-lg hover:bg-emerald-400 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Studio Header'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
