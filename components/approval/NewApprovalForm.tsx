"use client";

import { useState } from "react";
import { Field, FIELD_CLASS } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { APPROVAL_TITLE_MAX } from "@/lib/approval/types";

function thisMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function NewApprovalForm({
  disabled,
  onCreate,
}: {
  disabled: boolean;
  onCreate: (title: string, month: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [month, setMonth] = useState(thisMonth);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onCreate(title.trim(), month);
      }}
      className="flex flex-wrap items-end gap-3"
    >
      <div className="min-w-48 flex-1">
        <Field label="Name clients see">
          <input
            required
            maxLength={APPROVAL_TITLE_MAX}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={FIELD_CLASS}
          />
        </Field>
      </div>
      <Field label="Month">
        <input
          required
          type="month"
          pattern="\d{4}-\d{2}"
          placeholder="2027-01"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className={FIELD_CLASS}
        />
      </Field>
      <Button type="submit" variant="primary" disabled={disabled || !title.trim()}>
        Make link
      </Button>
    </form>
  );
}
