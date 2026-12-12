import { FIELD_CLASS } from "@/components/publish/PublishForm";
import type { SocialAccount } from "@/lib/publish/accounts";

/** The account a video goes to: its name, or a choice when several are connected. */
export function AccountPicker({
  account,
  ready,
  onChoose,
  disabled,
}: {
  account: SocialAccount;
  ready: SocialAccount[];
  onChoose: (id: string) => void;
  disabled: boolean;
}) {
  if (ready.length < 2) return <span className="truncate text-sm text-fg">{account.name}</span>;
  return (
    <select
      aria-label="Account"
      value={account.id}
      onChange={(e) => onChoose(e.target.value)}
      disabled={disabled}
      className={FIELD_CLASS}
    >
      {ready.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  );
}
