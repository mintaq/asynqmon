import React from "react";
import { flushSync } from "react-dom";
import Autocomplete, { autocompleteClasses } from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import { outlinedInputClasses } from "@mui/material/OutlinedInput";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { FixedSizeList, ListChildComponentProps } from "react-window";
import { GroupInfo } from "../api";
import { formatCount } from "./queueFormat";

interface Props {
  selected: GroupInfo | null;
  onSelect: (newVal: GroupInfo | null) => void;
  groups: GroupInfo[];
}

export default function GroupSelect(props: Props) {
  const [inputValue, setInputValue] = React.useState("");
  const listRef = React.useRef<FixedSizeList>(null);

  // The Autocomplete only highlights an option that is in the DOM. Home and
  // End jump to rows that usually are not rendered, so scroll there first
  // (synchronously, before the Autocomplete handles the key). Arrow and page
  // keys move by at most 5 rows, which the overscan keeps rendered.
  const handleKeyDown = (event: React.KeyboardEvent) => {
    const list = listRef.current;
    if (!list || (event.key !== "Home" && event.key !== "End")) return;
    // scrollToItem clamps the index to the last row.
    const index = event.key === "Home" ? 0 : Number.MAX_SAFE_INTEGER;
    flushSync(() => list.scrollToItem(index));
  };

  return (
    <ListRefContext.Provider value={listRef}>
      <Autocomplete
        id="task-group-selector"
        value={props.selected}
        onChange={(event, newValue: GroupInfo | null) => {
          props.onSelect(newValue);
        }}
        inputValue={inputValue}
        onInputChange={(event, newInputValue) => {
          setInputValue(newInputValue);
        }}
        disableListWrap
        options={props.groups}
        getOptionLabel={(option: GroupInfo) => option.group}
        // Groups are refetched on every poll, so compare them by name.
        isOptionEqualToValue={(option, value) => option.group === value.group}
        // Creating an element per option is cheap; only the rows that the
        // listbox below puts on screen are rendered.
        renderOption={({ key, ...optionProps }, option) => (
          <li key={key} {...optionProps}>
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                gap: 2,
                width: "100%",
                typography: "mono",
              }}
            >
              <span>{option.group}</span>
              <Box component="span" sx={{ color: "text.secondary" }}>
                {formatCount(option.size)}
              </Box>
            </Box>
          </li>
        )}
        renderInput={(params) => (
          <TextField
            {...params}
            placeholder="Select group"
            slotProps={{
              ...params.slotProps,
              input: {
                ...params.slotProps.input,
                startAdornment: (
                  <>
                    <Box
                      component="span"
                      sx={{ color: "text.secondary", mr: 1 }}
                    >
                      group
                    </Box>
                    {params.slotProps.input.startAdornment}
                  </>
                ),
              },
              htmlInput: {
                ...params.slotProps.htmlInput,
                "aria-label": "Select group",
              },
            }}
          />
        )}
        slotProps={{ listbox: { component: ListboxComponent } }}
        sx={(theme) => ({
          width: 320,
          [`& .${autocompleteClasses.inputRoot}`]: {
            height: 30,
            py: "0 !important",
            pl: "12px !important",
            borderRadius: `${theme.shape.borderRadius}px`,
            typography: "caption",
          },
          [`& .${autocompleteClasses.input}`]: {
            typography: "mono",
          },
          [`& .${outlinedInputClasses.notchedOutline}`]: {
            borderColor: "divider",
          },
        })}
        size="small"
        onKeyDown={handleKeyDown}
      />
    </ListRefContext.Provider>
  );
}

// Virtualized list, so that thousands of groups stay fast. Only the rows near
// the scroll position are rendered.
// Reference: https://mui.com/material-ui/react-autocomplete/#virtualization
// (that demo uses react-window v2; this is the same idea on react-window v1).

type OptionElement = React.ReactElement<React.HTMLAttributes<HTMLLIElement>>;

const LISTBOX_PADDING = 8; // px

const ListRefContext =
  React.createContext<React.RefObject<FixedSizeList | null> | null>(null);

function Row(props: ListChildComponentProps<OptionElement[]>) {
  const { data, index, style } = props;
  return React.cloneElement(data[index], {
    style: {
      ...style,
      top: (style.top as number) + LISTBOX_PADDING,
    },
  });
}

// The listbox props (role, id, class, event handlers) go to react-window's
// scrolling element.
const OuterElementContext = React.createContext<
  React.HTMLAttributes<HTMLElement>
>({});

const OuterElementType = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>((props, ref) => {
  const outerProps = React.useContext(OuterElementContext);
  // react-window and the Autocomplete both listen to the scroll; without
  // react-window's handler the rows would not follow the scroll position.
  const onScroll = (event: React.UIEvent<HTMLDivElement>) => {
    props.onScroll?.(event);
    outerProps.onScroll?.(event);
  };
  return <div ref={ref} {...props} {...outerProps} onScroll={onScroll} />;
});

// Adapter for react-window
const ListboxComponent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLElement>
>(function ListboxComponent(props, ref) {
  const { children, ...other } = props;
  // The option elements from renderOption, one per row.
  const itemData = React.Children.toArray(children).filter(
    (child): child is OptionElement => React.isValidElement(child)
  );
  const listRef = React.useContext(ListRefContext);
  const theme = useTheme();
  const smUp = useMediaQuery(theme.breakpoints.up("sm"), { noSsr: true });
  const itemCount = itemData.length;
  const itemSize = smUp ? 36 : 48;
  const height = Math.min(itemCount, 8) * itemSize;

  return (
    <div ref={ref}>
      <OuterElementContext.Provider value={other}>
        <FixedSizeList
          itemData={itemData}
          height={height + 2 * LISTBOX_PADDING}
          width="100%"
          ref={listRef}
          outerElementType={OuterElementType}
          innerElementType="ul"
          itemSize={itemSize}
          overscanCount={5}
          itemCount={itemCount}
        >
          {Row}
        </FixedSizeList>
      </OuterElementContext.Provider>
    </div>
  );
});
