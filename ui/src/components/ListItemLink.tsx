import React, { ReactElement } from "react";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Tooltip from "@mui/material/Tooltip";
import { alpha, Theme } from "@mui/material/styles";
import { useRouteMatch, Link as RouterLink } from "react-router-dom";
import { isDarkTheme } from "../theme";

// The selected item is drawn in the accent colour: primary in light mode,
// secondary in dark mode.
const accent = (theme: Theme) =>
  isDarkTheme(theme) ? theme.palette.secondary.main : theme.palette.primary.main;

interface Props {
  to: string;
  primary: string;
  icon?: ReactElement;
}

function ListItemLink(props: Props): ReactElement {
  const { icon, primary, to } = props;
  const isMatch = useRouteMatch({
    path: to,
    strict: true,
    sensitive: true,
    exact: true,
  });
  return (
    <li>
      <Tooltip title={primary} placement="right">
        <ListItemButton
          component={RouterLink}
          to={to}
          sx={[
            (theme) => ({
              borderTopRightRadius: theme.shell.navItemRadius,
              borderBottomRightRadius: theme.shell.navItemRadius,
            }),
            !!isMatch &&
              ((theme) => ({
                backgroundColor: alpha(accent(theme), 0x30 / 0xff),
              })),
          ]}
        >
          {icon && (
            // minWidth: MUI v4's default; the new default is 36px.
            <ListItemIcon sx={[{ minWidth: 56 }, !!isMatch && { color: accent }]}>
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
