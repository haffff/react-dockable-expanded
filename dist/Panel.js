import * as React from "react";
import styled from "styled-components";
import { FaEye, FaLock } from "react-icons/fa";
import { IoClose } from "react-icons/io5";
import { VscChromeMinimize } from "react-icons/vsc";
import { BsChevronDown, BsThreeDots } from "react-icons/bs";
const StyledPanelRoot = styled.div `
  position: absolute;
  box-sizing: border-box;
  contain: strict;
  ${(props) => props.floating &&
    `box-shadow: 0 8px 32px rgba(0,0,0,0.55), 0 2px 8px rgba(0,0,0,0.35);`}
`;
const StyledTabRow = styled.div `
  background-color: var(--dockable-panelBkg);
  box-sizing: border-box;
  width: 100%;
  height: 100%;

  display: grid;
  grid-template: auto 1fr / 1fr;
  overflow: hidden;

  border: 1px solid var(--dockable-panelInactiveBorder);
  transition: border-color 0.15s ease;

  &.active {
    border: 1px solid var(--dockable-panelActiveBorder);
  }
`;
const StyledTabRowInner = styled.div `
  background-color: var(--dockable-voidBkg);
  text-align: left;
  grid-row: 1;
  grid-column: 1;

  display: flex;
  min-width: 0;
  height: ${(props) => props.tabHeight}px;

  overflow: hidden;
  user-select: none;
`;
// The tabs: they scroll (wheel, or to the current tab) without a scrollbar, and the
// ⋯ after them lists the ones that don't fit.
const StyledTabStrip = styled.div `
  display: flex;
  flex: 0 1 auto;
  min-width: 0;
  height: 100%;

  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
`;
const StyledOverflowButton = styled.button `
  flex-shrink: 0;
  align-self: center;
  display: inline-flex;
  align-items: center;
  gap: 0.2em;
  border: 1px solid var(--dockable-panelInactiveBorder);
  border-radius: 0.75em;
  background-color: var(--dockable-panelTabBkg);
  margin-left: 0.25em;
  padding: 0 0.45em;
  height: 1.4em;
  cursor: pointer;
  font: inherit;
  font-size: 0.8em;
  line-height: 1;
  white-space: nowrap;
  color: var(--dockable-panelTabTextColor);

  &:hover {
    background-color: var(--dockable-buttonHoverBkg);
  }
`;
const StyledTab = styled.div `
  flex-shrink: 0;
  display: grid;
  grid-template: auto / auto auto;
  justify-items: start;
  align-items: center;

  min-width: max-content;
  height: 100%;
  box-sizing: border-box;
  margin-right: 1px;
  padding-left: 0.75em;
  padding-right: 0.5em;
  user-select: none;

  color: ${(props) => props.isCurrentTab
    ? "var(--dockable-panelTabActiveTextColor)"
    : "var(--dockable-panelTabTextColor)"};
  background-color: ${(props) => props.isCurrentTab
    ? "var(--dockable-panelTabActiveBkg)"
    : "var(--dockable-panelTabBkg)"};

  border-bottom: 2px solid
    ${(props) => props.isCurrentTab ? "var(--dockable-anchorColor)" : "transparent"};

  transition: background-color 0.1s ease, border-color 0.1s ease;
`;
const StyledButton = styled.button `
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border: 0;
  border-radius: 0.25em;
  background-color: transparent;
  padding: 0.1em 0.3em;
  cursor: pointer;
  margin-left: 0.25em;
  width: 1.5em;
  height: 1.5em;

  color: ${(props) => props.isCurrentTab
    ? "var(--dockable-panelTabActiveTextColor)"
    : "var(--dockable-panelTabInactiveButtonColor)"};

  transition: background-color 0.1s ease, color 0.1s ease;

  &:hover {
    background-color: var(--dockable-buttonHoverBkg);
    color: var(--dockable-panelTabTextColor);
  }

  &:active {
    background-color: var(--dockable-buttonHoverBkg);
    color: var(--dockable-panelTabTextColor);
  }
`;
const StyledTabRowEmptySpace = styled.div `
  flex: 1 0 auto;
  min-width: 2em;
  pointer-events: none;
  display: flex;
  flex-direction: row-reverse;
  align-items: center;
  padding-right: 0.25em;
`;
const StyledLockBadge = styled.span `
  display: inline-flex;
  align-items: center;
  margin-left: 0.5em;
  color: var(--dockable-panelTabInactiveButtonColor);
`;
const headerIconSize = 12;
// Header buttons must not start a header drag (the tab row's mousedown).
const stopDrag = (ev) => ev.stopPropagation();
export function ContainerPanel(props) {
    const panelRect = props.panelRect;
    const isActivePanel = props.state.ref.current.activePanel === panelRect.panel;
    const hiddenTabRow = props.panelRect.panel.isHeaderHidden;
    const isRootPanel = props.panelRect.panel === props.state.ref.current.rootPanel;
    const isLocked = props.panelRect.panel.isLocked;
    // Whether the tabs are wider than their strip, and how many are out of view:
    // then "+N ▾" shows after them.
    const stripRef = React.useRef(null);
    const [overflowing, setOverflowing] = React.useState(false);
    const [hiddenTabs, setHiddenTabs] = React.useState(0);
    const tabsKey = panelRect.panel.contentList
        .map((content) => content.contentId + ":" + (content.title ?? ""))
        .join("|");
    React.useLayoutEffect(() => {
        const strip = stripRef.current;
        if (!strip) {
            setOverflowing(false);
            return;
        }
        const measure = () => {
            const over = strip.scrollWidth > strip.clientWidth + 1;
            setOverflowing(over);
            // Tabs not wholly in view (cut ones count), at least one while they don't fit.
            let hidden = 0;
            for (const child of Array.from(strip.children)) {
                const left = child.offsetLeft - strip.offsetLeft;
                if (left < strip.scrollLeft - 1 || left + child.offsetWidth > strip.scrollLeft + strip.clientWidth + 1)
                    hidden++;
            }
            setHiddenTabs(over ? Math.max(1, hidden) : 0);
        };
        measure();
        strip.addEventListener("scroll", measure, { passive: true });
        const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
        observer?.observe(strip);
        return () => {
            strip.removeEventListener("scroll", measure);
            observer?.disconnect();
        };
    }, [tabsKey, hiddenTabRow, panelRect.rect.w]);
    // The current tab is always in view (the strip alone scrolls, not the page).
    React.useLayoutEffect(() => {
        const strip = stripRef.current;
        const tab = strip?.children[panelRect.panel.currentTabIndex];
        if (!strip || !tab)
            return;
        const left = tab.offsetLeft - strip.offsetLeft;
        if (left < strip.scrollLeft)
            strip.scrollLeft = left;
        else if (left + tab.offsetWidth > strip.scrollLeft + strip.clientWidth)
            strip.scrollLeft = left + tab.offsetWidth - strip.clientWidth;
    }, [panelRect.panel.currentTabIndex, tabsKey, overflowing]);
    // A mouse wheel over the tabs scrolls them sideways.
    React.useEffect(() => {
        const strip = stripRef.current;
        if (!strip)
            return;
        const onWheel = (ev) => {
            if (strip.scrollWidth <= strip.clientWidth || Math.abs(ev.deltaX) > Math.abs(ev.deltaY))
                return;
            ev.preventDefault();
            strip.scrollLeft += ev.deltaY;
        };
        strip.addEventListener("wheel", onWheel, { passive: false });
        return () => strip.removeEventListener("wheel", onWheel);
    }, [hiddenTabRow]);
    const generateInnerTabRow = () => {
        return (React.createElement(StyledTabRowInner, { draggable: true, tabHeight: props.tabHeight, onMouseDown: (ev) => {
                props.onClickPanel();
                props.onDragHeader(ev, null);
            } },
            React.createElement(StyledTabStrip, { ref: stripRef }, panelRect.panel.contentList.map((content, tabNumber) => (React.createElement(StyledTab, { key: content.contentId, isCurrentTab: panelRect.panel.currentTabIndex == tabNumber, onMouseDown: (ev) => {
                    props.onClickTab(tabNumber);
                    props.onDragHeader(ev, tabNumber);
                } },
                React.createElement("span", null, content.title || `Content ${content.contentId}`),
                React.createElement(StyledButton, { title: "Close Tab", isCurrentTab: panelRect.panel.currentTabIndex == tabNumber, onClick: (ev) => {
                        props.onClickTab(tabNumber);
                        props.onCloseTab(ev, tabNumber);
                    } },
                    React.createElement(IoClose, null)))))),
            overflowing && (React.createElement(StyledOverflowButton, { title: "All tabs", "aria-label": `All tabs (${hiddenTabs} hidden)`, onMouseDown: stopDrag, onClick: (ev) => {
                    props.onOpenTabsMenu(ev.currentTarget.getBoundingClientRect());
                } },
                "+",
                hiddenTabs,
                React.createElement(BsChevronDown, { size: 9 }))),
            React.createElement(StyledTabRowEmptySpace, null, !isRootPanel && (React.createElement(React.Fragment, null,
                React.createElement(StyledButton, { title: "Close", isCurrentTab: true, onMouseDown: stopDrag, onClick: (ev) => {
                        props.onCloseWindow(ev);
                    } },
                    React.createElement(IoClose, { size: headerIconSize })),
                panelRect.floating && (React.createElement(StyledButton, { title: "Minimize", isCurrentTab: true, onMouseDown: stopDrag, onClick: (ev) => {
                        props.onMinimize(ev);
                    } },
                    React.createElement(VscChromeMinimize, { size: headerIconSize }))),
                React.createElement(StyledButton, { title: "More", isCurrentTab: true, onMouseDown: stopDrag, onClick: (ev) => {
                        props.onOpenMenu(ev.currentTarget.getBoundingClientRect());
                    } },
                    React.createElement(BsThreeDots, { size: headerIconSize })),
                isLocked && (React.createElement(StyledLockBadge, { title: "Position locked" },
                    React.createElement(FaLock, { size: 9 }))))))));
    };
    const generateCompactModeSwitch = () => {
        return (React.createElement(StyledButton, { title: "Show Header", style: { position: "absolute", right: 2 }, isCurrentTab: true, onClick: (ev) => {
                props.onHidePanel(ev, !hiddenTabRow);
            } },
            React.createElement(FaEye, { size: 8, style: { color: "gray" } })));
    };
    const generateCompactTabRow = () => {
        if (panelRect.panel.contentList.length === 1) {
            return React.createElement(React.Fragment, null, generateCompactModeSwitch());
        }
        let hasNext = panelRect.panel.currentTabIndex < panelRect.panel.contentList.length - 1;
        let hasPrev = panelRect.panel.currentTabIndex > 0;
        return (React.createElement(StyledTabRowInner, { tabHeight: props.tabHeight, onMouseDown: (ev) => {
                props.onClickPanel();
                props.onDragHeader(ev, null);
            } },
            React.createElement(StyledButton, { onClick: () => {
                    if (hasPrev) {
                        props.onClickTab(panelRect.panel.currentTabIndex - 1);
                    }
                }, isCurrentTab: true }, "<"),
            React.createElement(StyledButton, { isCurrentTab: true }, panelRect.panel.currentTabIndex + 1),
            React.createElement(StyledButton, { onClick: () => {
                    if (hasNext) {
                        props.onClickTab(panelRect.panel.currentTabIndex + 1);
                    }
                }, isCurrentTab: true }, ">"),
            generateCompactModeSwitch()));
    };
    return (React.createElement(StyledPanelRoot, { floating: panelRect.floating, style: {
            left: `${panelRect.rect.x}px`,
            top: `${panelRect.rect.y}px`,
            width: `${panelRect.rect.w + 1}px`,
            height: `${panelRect.rect.h + 1}px`,
            zIndex: panelRect.zIndex * 3 + (isActivePanel ? 1 : 0),
        } },
        React.createElement(StyledTabRow, { className: isActivePanel ? "active" : undefined }, !hiddenTabRow ? generateInnerTabRow() : generateCompactTabRow())));
}
//# sourceMappingURL=Panel.js.map