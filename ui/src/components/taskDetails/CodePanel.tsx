import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import { isJsonPayload, prettifyPayload } from "../../utils";
import { Panel } from "../shared/Panel";
import SyntaxHighlighter from "../SyntaxHighlighter";
import CopyButton from "./CopyButton";
import { formatCount } from "../queueFormat";

// What the default payload and result formatters (conversion_helpers.go)
// send instead of bytes that are not printable as text.
const NON_PRINTABLE = "non-printable bytes";

// CodePanel shows a payload or a result: its size in bytes and its format,
// then the value, pretty-printed when it is JSON. A binary value gets a note
// instead of the formatter's placeholder.
export default function CodePanel({
  title,
  value,
}: {
  title: string;
  value: string;
}) {
  const theme = useTheme();
  const binary = value === NON_PRINTABLE || value === "";
  const isJson = !binary && isJsonPayload(value);
  const shown = isJson ? prettifyPayload(value) : value;
  // In bytes, as stored, not characters.
  const size = new TextEncoder().encode(value).length;
  return (
    <Panel
      title={title}
      actions={
        !binary && (
          <>
            <Box
              component="span"
              sx={{ typography: "mono", color: "text.secondary" }}
            >
              {`${formatCount(size)} B · ${isJson ? "json" : "text"}`}
            </Box>
            <CopyButton text={shown} what={title.toLowerCase()} />
          </>
        )
      }
    >
      {binary ? (
        <Box
          sx={{
            px: 2,
            py: 2.5,
            color: "text.secondary",
            bgcolor: "background.sunken",
          }}
        >
          {value === "" ? "Empty." : "Binary data: not printable as text."}
        </Box>
      ) : (
        <SyntaxHighlighter
          language={isJson ? "json" : "text"}
          wrapLongLines
          customStyle={{
            margin: 0,
            padding: theme.spacing(1.5, 2),
            maxHeight: 420,
          }}
        >
          {shown}
        </SyntaxHighlighter>
      )}
    </Panel>
  );
}
