import { ReactElement } from "react";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Tooltip from "@mui/material/Tooltip";
import { alpha, Theme } from "@mui/material/styles";
import { useMatch, Link as RouterLink } from "react-router";
import { isDarkTheme } from "../theme";

// The selected item is drawn in the accent colour: primary in light mode,
// secondary in dark mode.
const accent = (theme: Theme) =>
  isDarkTheme(theme) ? theme.palette.secondary.main : theme.palette.primary.main;

// Styles of every item in the navigation drawer, also used by the external
// "Send Feedback" link in App.tsx.
export const navItemSx = (theme: Theme) => ({
  borderTopRightRadius: theme.shell.navItemRadius,
  borderBottomRightRadius: theme.shell.navItemRadius,
});
// minWidth: MUI v4's default; MUI 9's default is 36px.
export const navItemIconSx = { minWidth: 56 };

interface Props {
  to: string;
  primary: string;
  icon?: ReactElement;
}

function ListItemLink(props: Props): ReactElement {
  const { icon, primary, to } = props;
  const isMatch = useMatch({ path: to, caseSensitive: true, end: true });
  return (
    <li>
      <Tooltip title={primary} placement="right">
        <ListItemButton
          component={RouterLink}
          to={to}
          sx={[
            navItemSx,
            !!isMatch &&
              ((theme) => ({
                backgroundColor: alpha(accent(theme), 0x30 / 0xff),
              })),
          ]}
        >
          {icon && (
            <ListItemIcon sx={[navItemIconSx, !!isMatch && { color: accent }]}>
              {icon}
            </ListItemIcon>
          )}
          <ListItemText
            primary={primary}
            slotProps={{
              primary: isMatch
                ? { sx: { fontWeight: 600, color: accent } }
                : undefined,
            }}
          />
        </ListItemButton>
      </Tooltip>
    </li>
  );
}

export default ListItemLink;
