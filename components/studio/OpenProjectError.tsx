/** Why a project did not open, with a way to add a file it needs. */
export function OpenProjectError({
  error,
  isFileMissing,
  onChooseFile,
}: {
  error: string;
  isFileMissing: boolean;
  onChooseFile: (file: File) => void;
}) {
  return (
    <div role="alert" className="space-y-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-fg">
      <p>{error}</p>
      {isFileMissing && (
        <input
          type="file"
          accept="audio/*,video/*,image/*"
          aria-label="Choose the missing file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onChooseFile(file);
          }}
        />
      )}
    </div>
  );
}
