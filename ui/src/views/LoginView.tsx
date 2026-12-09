// LoginView takes the whole window, in place of the sidebar and the screen,
// when the API has answered 401. The URL doesn't change, so after the login
// the Operator is back on the page they were on.
import { ReactNode, SubmitEvent, useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import InputBase from "@mui/material/InputBase";
import { useTheme } from "@mui/material/styles";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import { login } from "../api";
import { useAuth } from "../auth";
import { iconSize, isDarkTheme, radius } from "../theme";
import { logRequestError, toErrorString } from "../utils";
import logoUrl from "../images/logo-color.svg";
import logoDarkThemeUrl from "../images/logo-white.svg";

function Field({
  label,
  type,
  value,
  onChange,
  autoComplete,
  autoFocus,
}: {
  label: string;
  type: "text" | "password";
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  return (
    <Box>
      <Box
        component="label"
        htmlFor={id}
        sx={{ display: "block", typography: "caption", color: "text.secondary", mb: 0.5 }}
      >
        {label}
      </Box>
      <InputBase
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        required
        sx={{
          width: "100%",
          height: (theme) => theme.shell.density.head,
          px: 1,
          border: 1,
          borderColor: "divider",
          borderRadius: radius("chip"),
          "& input": { p: 0 },
        }}
      />
    </Box>
  );
}

function LoginError({ children }: { children: ReactNode }) {
  return (
    <Box
      role="alert"
      sx={{ display: "flex", alignItems: "flex-start", gap: 0.75, color: "error.main" }}
    >
      <ErrorOutlineIcon aria-hidden="true" sx={{ fontSize: iconSize("sm"), mt: "2px" }} />
      <span>{children}</span>
    </Box>
  );
}

export default function LoginView() {
  const theme = useTheme();
  const { loggedIn } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const headingId = useId();

  // The one mutation whose failure is not a snackbar: the form shows it
  // under the fields (LoginError), next to what the Operator retypes.
  const { mutate, isPending, error } = useMutation({
    mutationFn: () => login(username, password),
    onSuccess: loggedIn,
    onError: (err) => logRequestError("login", err),
  });

  const handleSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    mutate();
  };

  // The server says only that the pair is wrong, never which half.
  const errorMessage =
    error?.response?.status === 401
      ? "Invalid username or password."
      : error
        ? `Could not log in: ${toErrorString(error)}`
        : null;

  return (
    <Box
      component="main"
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        px: 2,
      }}
    >
      <Box
        component="form"
        aria-labelledby={headingId}
        onSubmit={handleSubmit}
        noValidate
        sx={{
          width: "100%",
          maxWidth: 360,
          display: "flex",
          flexDirection: "column",
          gap: 2,
          p: 3.5,
          border: 1,
          borderColor: "divider",
          borderRadius: radius("dialog"),
          bgcolor: "background.paper",
        }}
      >
        <Box
          component="img"
          src={isDarkTheme(theme) ? logoDarkThemeUrl : logoUrl}
          alt="Asynqmon"
          sx={{ height: 26, alignSelf: "flex-start" }}
        />
        <Box>
          <Box component="h1" id={headingId} sx={{ typography: "h1", m: 0 }}>
            Log in
          </Box>
          <Box sx={{ color: "text.secondary", mt: 0.5 }}>
            Use the credentials this console was started with.
          </Box>
        </Box>
        <Field
          label="Username"
          type="text"
          value={username}
          onChange={setUsername}
          autoComplete="username"
          autoFocus
        />
        <Field
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />
        {errorMessage && <LoginError>{errorMessage}</LoginError>}
        <Button
          type="submit"
          variant="contained"
          disableElevation
          disabled={isPending}
          startIcon={isPending ? <CircularProgress size={14} color="inherit" /> : undefined}
        >
          Log in
        </Button>
      </Box>
    </Box>
  );
}
