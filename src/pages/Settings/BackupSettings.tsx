import { useRef, useState, type ChangeEvent } from 'react';
import { AnimatedIcon } from '../../components/AnimatedIcon/AnimatedIcon';
import { deckRepository } from '../../data/decks';
import { exportBackup, importBackup, MAX_BACKUP_BYTES } from '../../data/backup';
import { useText } from '../../store/i18n';

export function BackupSettings() {
	const t = useText();
	const [pending, setPending] = useState(false);
	const [message, setMessage] = useState('');
	const [error, setError] = useState(false);
	const inputRef = useRef<HTMLInputElement>(null);
	async function download() {
		if (pending) return;
		setPending(true); setMessage(''); setError(false);
		try {
			const recovery = !!deckRepository.migrationError;
			const data = recovery ? await deckRepository.recoverySnapshot() : await exportBackup(deckRepository);
			const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
			if (!recovery && blob.size > MAX_BACKUP_BYTES) { setMessage(t.backupTooLarge); setError(true); return; }
			const url = URL.createObjectURL(blob);
			const anchor = document.createElement('a');
			anchor.href = url; anchor.download = `${data.format}-${new Date().toISOString().slice(0, 10)}.json`;
			anchor.click();
			if (recovery) setMessage(t.recoveryInfo);
			window.setTimeout(() => URL.revokeObjectURL(url), 1000);
		} catch { setMessage(t.exportError); setError(true); }
		finally { setPending(false); }
	}
	async function upload(event: ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0];
		event.target.value = '';
		if (!file || pending) return;
		setPending(true); setMessage(''); setError(false);
		try {
			if (file.size > MAX_BACKUP_BYTES) { setMessage(t.backupTooLarge); setError(true); return; }
			const count = await importBackup(deckRepository, JSON.parse(await file.text()) as unknown);
			setMessage(`${t.backupSuccess} ${count}`);
		} catch { setMessage(t.backupError); setError(true); }
		finally { setPending(false); }
	}
	return <section className="settings__section" aria-labelledby="backup-title">
		<h2 id="backup-title">{t.backupTitle}</h2><p>{t.backupDescription}</p>
		<div className="settings__backup-actions">
			<button type="button" disabled={pending} onClick={() => void download()}><AnimatedIcon name="download" size={18} />{t.exportBackup}</button>
			<button type="button" disabled={pending} onClick={() => inputRef.current?.click()}><AnimatedIcon name="upload" size={18} />{t.importBackup}</button>
			<input ref={inputRef} className="settings__file" type="file" accept=".json,application/json" onChange={(event) => void upload(event)} tabIndex={-1} aria-hidden="true" />
		</div>
		{pending && <p role="status">{t.backupSaving}</p>}
		{message && <p className={error ? 'settings__backup-error' : ''} role={error ? 'alert' : 'status'}>{message}</p>}
	</section>;
}
