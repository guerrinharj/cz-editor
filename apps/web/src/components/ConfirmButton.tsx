import { useRef } from "react";
import { HardwareButton } from "@cz/ui/Hardware";
import { host } from "../store";

// The embedded browser has no window.confirm delegate.
export function ConfirmButton({
  label,
  question,
  accept,
}: {
  label: string;
  question: string;
  accept: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  if (!host)
    return (
      <HardwareButton
        onClick={() => {
          if (confirm(question)) accept();
        }}
      >
        {label}
      </HardwareButton>
    );
  return (
    <>
      <HardwareButton onClick={() => dialog.current?.showModal()}>
        {label}
      </HardwareButton>
      <dialog ref={dialog} className="patchNameDialog" aria-label={question}>
        <p>{question}</p>
        <div className="tools">
          <HardwareButton onClick={() => dialog.current?.close()}>
            Cancel
          </HardwareButton>
          <HardwareButton
            onClick={() => {
              dialog.current?.close();
              accept();
            }}
          >
            {label}
          </HardwareButton>
        </div>
      </dialog>
    </>
  );
}
