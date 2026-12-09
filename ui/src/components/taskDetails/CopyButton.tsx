import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { useNotify } from "../../notifications";
import { iconSize } from "../../theme";

// CopyButton copies text to the clipboard and says whether it could. what
// names the text in lower case ("task ID", "payload").
export default function CopyButton({
  text,
  what,
}: {
  text: string;
  what: string;
}) {
  const notify = useNotify();
  const label = `Copy ${what}`;
  const copy = () => {
    // The clipboard exists only on a secure page (https or localhost).
    if (!navigator.clipboard) {
      notify(`Could not copy ${what}: the clipboard needs an https page`, {
        error: true,
      });
      return;
    }
    navigator.clipboard.writeText(text).then(
      () => notify(`${what.charAt(0).toUpperCase()}${what.slice(1)} copied`),
      (error: Error) =>
        notify(`Could not copy ${what}: ${error.message}`, { error: true })
    );
  };
  return (
    <Tooltip title={label}>
      <IconButton
        size="small"
        aria-label={label}
        onClick={copy}
        sx={{ p: 0.5, color: "text.secondary" }}
      >
        <ContentCopyIcon sx={{ fontSize: iconSize("sm") }} />
      </IconButton>
    </Tooltip>
  );
}
