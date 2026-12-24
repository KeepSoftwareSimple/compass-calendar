import { ArrowSquareOutIcon } from "@phosphor-icons/react/dist/csr/ArrowSquareOut";
import { type KeyboardEvent, useState } from "react";
import { APP_SHORTCUT_BINDINGS } from "@core/shortcuts/app-shortcut-bindings";
import { CopyButton } from "@web/components/CopyButton/CopyButton";
import {
  type EventLink,
  formatLinkText,
  normalizeLinkInput,
} from "@web/events/event-links.util";
import { FORM_CARD_FIELD_INPUT_CLASSNAME } from "@web/views/Forms/EventForm/FormCardIconRow";

interface EventLinksFieldProps {
  links: readonly EventLink[];
  /** Shows the "Add link" input. */
  editable: boolean;
  onAddLink: (url: string) => void;
  /** Focus target for the meeting link field jump: the first link, else the
   * input. */
  targetId?: string;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
}

const ERROR_ID = "event-form-link-error";

/** The event's links, styled as links, plus an input to attach another. */
export function EventLinksField({
  links,
  editable,
  onAddLink,
  targetId,
  onKeyDown,
}: EventLinksFieldProps) {
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);

  const commit = () => {
    if (!value.trim()) return;
    const url = normalizeLinkInput(value);
    if (!url) {
      setInvalid(true);
      return;
    }
    onAddLink(url);
    setValue("");
    setInvalid(false);
  };

  return (
    <div className="flex min-w-0 flex-col gap-1">
      {links.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {links.map((link, index) => {
            const text = link.label ?? formatLinkText(link.url);
            return (
              <li key={link.url} className="flex min-w-0 items-center gap-2">
                <a
                  id={index === 0 ? targetId : undefined}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={link.url}
                  className="c-focus-ring flex min-w-0 flex-1 items-center gap-1 rounded-xs text-accent text-sm underline underline-offset-2 hover:text-accent-hover"
                >
                  <span className="min-w-0 truncate">{text}</span>
                  <ArrowSquareOutIcon
                    aria-hidden="true"
                    className="shrink-0"
                    size={12}
                  />
                </a>
                <CopyButton
                  label={`copy ${text}`}
                  text={link.url}
                  shortcutKeys={
                    index === 0
                      ? APP_SHORTCUT_BINDINGS.editCopyMeetingLink.keycaps
                      : undefined
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
      {editable && (
        <>
          <input
            id={links.length === 0 ? targetId : undefined}
            type="url"
            inputMode="url"
            value={value}
            placeholder={links.length > 0 ? "Add another link" : "Add link"}
            aria-label="Add link"
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? ERROR_ID : undefined}
            className={FORM_CARD_FIELD_INPUT_CLASSNAME}
            onChange={(event) => {
              setValue(event.target.value);
              setInvalid(false);
            }}
            onBlur={commit}
            onKeyDown={(event) => {
              onKeyDown?.(event);
              if (event.key === "Enter" && !event.shiftKey && value.trim()) {
                // Enter adds the link instead of submitting the form.
                event.preventDefault();
                event.stopPropagation();
                commit();
              }
            }}
          />
          {invalid && (
            <p id={ERROR_ID} className="text-error text-xs">
              Paste a web link, like zoom.us/j/123.
            </p>
          )}
        </>
      )}
    </div>
  );
}
