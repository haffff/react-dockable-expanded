import * as React from "react";
import * as Dockable from "./index.js";
import styled from "styled-components";

const StyledContainer = styled.div<{}>`
  --dockable-voidBkg: #1a1a1a;
  --dockable-panelBkg: #1e1e1e;
  --dockable-panelInactiveBorder: #333333;
  --dockable-panelActiveBorder: #555555;
  --dockable-panelTabBkg: #272727;
  --dockable-panelTabTextColor: #e8e8e8;
  /* The current tab: the panel colour and the tab text colour unless set. */
  --dockable-panelTabActiveBkg: var(--dockable-panelBkg);
  --dockable-panelTabActiveTextColor: var(--dockable-panelTabTextColor);
  --dockable-panelTabInactiveButtonColor: rgba(255,255,255,0.2);
  --dockable-overlayColor: #00aaff18;
  --dockable-anchorColor: #00aaff;
  --dockable-buttonHoverBkg: #3a3a3a;
  --dockable-scrollbarColor: #555555;

  width: 100%;
  height: 100%;
  background-color: var(--dockable-voidBkg);
`;

const StyledContentRoot = styled.div<{
  isCurrentTab: boolean;
  isMinimized: boolean;
}>`
  display: ${(props) => (props.isCurrentTab && !props.isMinimized ? "grid" : "none")};
  grid-template: 100% / 100%;

  position: absolute;
  box-sizing: border-box;
  contain: strict;

  color: #fff;
  text-align: left;

  background-color: transparent;
  overflow: hidden;
`;

const StyledContentInner = styled.div`
  grid-row: 1;
  grid-column: 1;
  width: 100%;
  height: 100%;
`;

const StyledBottomRightResizeHandle = styled.div<{
  size: number;
}>`
  width: ${(props) => props.size}px;
  height: ${(props) => props.size}px;

  grid-row: 1;
  grid-column: 1;
  align-self: end;
  justify-self: end;

  cursor: nwse-resize;
  z-index: 1;
  border-radius: 2px 0 0 0;
  transition: background-color 0.15s ease;

  &:hover {
    background-color: var(--dockable-anchorColor);
    opacity: 0.5;
  }
`;

const StyledMenu = styled.div`
  position: absolute;
  z-index: 1002;
  min-width: 160px;
  padding: 4px;
  box-sizing: border-box;

  background-color: var(--dockable-panelBkg);
  border: 1px solid var(--dockable-panelActiveBorder);
  border-radius: 6px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  user-select: none;
`;

const StyledMenuItem = styled.button`
  display: block;
  width: 100%;
  padding: 0.35em 0.75em;
  border: 0;
  border-radius: 4px;
  background-color: transparent;
  color: var(--dockable-panelTabTextColor);
  font: inherit;
  font-size: 0.85em;
  text-align: left;
  cursor: pointer;

  &:hover {
    background-color: var(--dockable-buttonHoverBkg);
  }

  &.current {
    color: var(--dockable-panelTabActiveTextColor);
    box-shadow: inset 2px 0 0 var(--dockable-anchorColor);
  }
`;

// Which key must be held while dragging a panel header for it to dock.
// "None" docks without any key (the original behaviour).
export type DockModifier = "Shift" | "Ctrl" | "Alt" | "None";

function isDockModifierHeld(
  ev: { shiftKey: boolean; ctrlKey: boolean; altKey: boolean },
  modifier: DockModifier
) {
  switch (modifier) {
    case "None":
      return true;
    case "Ctrl":
      return ev.ctrlKey;
    case "Alt":
      return ev.altKey;
    default:
      return ev.shiftKey;
  }
}

interface PanelMenuState {
  panel: Dockable.Panel;
  // "tabs": the list of the panel's tabs (the ⋯ after tabs that don't fit).
  kind: "panel" | "tabs";
  x: number;
  y: number;
}

const StyledDivider = styled.div`
  transition: background-color 0.15s ease;

  &:hover {
    background-color: var(--dockable-anchorColor);
    opacity: 0.5;
  }
`;

// One panel's content and its ContentContext. The context value only changes when
// something about THIS content's panel changes (its content, panel, tab, size or
// floating). It used to be a new object on every Container render, and every dock
// commit (a click in any panel, each mouse move while dragging or resizing one)
// re-renders the Container, so every panel reading the context re-rendered every
// time. With a stable value React skips the unchanged content element.
// layoutContent is read through a getter, so whoever reads it gets the latest one.
function ContentHost(props: {
  layoutContent: Dockable.LayoutContent;
  setTitle: (layoutContent: Dockable.LayoutContent, title: string) => void;
  setPreferredSize: (layoutContent: Dockable.LayoutContent, width: number, height: number) => void;
}) {
  const latest = React.useRef(props);
  latest.current = props;

  const { layoutContent } = props;
  const value = React.useMemo(
    () => ({
      get layoutContent() {
        return latest.current.layoutContent;
      },
      setTitle: (title: string) =>
        latest.current.setTitle(latest.current.layoutContent, title),
      setPreferredSize: (w: number, h: number) =>
        latest.current.setPreferredSize(latest.current.layoutContent, w, h),
    }),
    [
      layoutContent.content,
      layoutContent.panel,
      layoutContent.tabIndex,
      layoutContent.layoutPanel.rect.w,
      layoutContent.layoutPanel.rect.h,
      layoutContent.panel.floating,
    ]
  );

  return (
    <Dockable.ContentContext.Provider value={value}>
      <StyledContentInner>{layoutContent.content.element}</StyledContentInner>
    </Dockable.ContentContext.Provider>
  );
}

export function Container(props: {
  state: Dockable.RefState<Dockable.State>;

  anchorSize?: number;
  resizeHandleSize?: number;
  dividerSize?: number;
  tabHeight?: number;
  dockModifier?: DockModifier;

  onPopOut?: (
    element: Dockable.ContentElement,
    title: string,
    contentId: Dockable.ContentId
  ) => void;

  /**
   * Extra items for a panel's ⋯ header menu, about the panel's current tab. Called each time
   * the menu opens; return [] for none. Shown after "Pop out to window".
   */
  menuItems?: (content: Dockable.Content) => ContainerMenuItem[];
}) {
  const [rect, setRect] = React.useState(new Dockable.Rect(0, 0, 0, 0));
  const rootRef = React.useRef<HTMLDivElement>(null);

  const anchorSize = props.anchorSize ?? 5;
  const resizeHandleSize = props.resizeHandleSize ?? 10;
  const dividerSize = props.dividerSize ?? 6;
  const tabHeight = props.tabHeight ?? 25;

  // Read through a ref by the drag handler, so changing the setting mid-session
  // applies to the next drag without re-creating any handlers.
  const dockModifierRef = React.useRef<DockModifier>("Shift");
  dockModifierRef.current = props.dockModifier ?? "Shift";

  const [menu, setMenu] = React.useState<PanelMenuState | null>(null);

  React.useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") close();
    };
    // Item mousedowns stop propagation, so any mousedown reaching the window is outside.
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menu]);

  React.useLayoutEffect(() => {
    const onResize = () => {
      if (!rootRef.current) return;

      const elemRect = rootRef.current!.getBoundingClientRect();

      setRect(
        new Dockable.Rect(
          elemRect.x,
          elemRect.y,
          elemRect.width,
          elemRect.height
        )
      );
    };

    onResize();

    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const rectRef = React.useRef<Dockable.Rect>(null!);
  rectRef.current = rect;

  const layoutRef = React.useRef<Dockable.Layout>(null!);
  layoutRef.current = React.useMemo(() => {
    return Dockable.getLayout(
      props.state.ref.current,
      new Dockable.Rect(rect.x, rect.y, rect.w - 1, rect.h - 1)
    );
  }, [rect, props.state.updateToken]);

  const setTitle = (layoutContent: Dockable.LayoutContent, title: string) => {
    if (layoutContent.content.title != title) {
      window.requestAnimationFrame(() => {
        layoutContent.content.title = title;
        props.state.commit();
      });
    }
  };

  const setPreferredSize = (
    layoutContent: Dockable.LayoutContent,
    width: number,
    height: number
  ) => {
    if (
      layoutContent.tabIndex == layoutContent.panel.currentTabIndex &&
      (width != layoutContent.panel.preferredWidth ||
        height != layoutContent.panel.preferredHeight)
    ) {
      window.requestAnimationFrame(() => {
        layoutContent.panel.preferredWidth = width;
        layoutContent.panel.preferredHeight = height;

        layoutContent.panel.rect = new Dockable.Rect(
          layoutContent.panel.rect.x,
          layoutContent.panel.rect.y,
          width,
          height
        );

        props.state.commit();
      });
    }
  };

  const openMenu = (panel: Dockable.Panel, kind: PanelMenuState["kind"], buttonRect: DOMRect) => {
    // A second click on the same button closes the menu.
    if (menu?.panel === panel && menu.kind === kind) {
      setMenu(null);
      return;
    }
    const containerRect = rootRef.current!.getBoundingClientRect();
    setMenu({
      panel,
      kind,
      x: buttonRect.right - containerRect.x,
      y: buttonRect.bottom - containerRect.y + 2,
    });
  };

  return (
    <StyledContainer ref={rootRef}>
      {layoutRef.current.panelRects.filter((panelRect) => !panelRect.minimized).map((panelRect) => (
        <Dockable.ContainerPanel
          key={panelRect.panel.id}
          state={props.state}
          panelRect={panelRect}
          tabHeight={tabHeight}
          onClickPanel={() =>
            handleClickedPanel(props.state, panelRect.panel, null)
          }
          onClickTab={(tabNumber) =>
            handleClickedPanel(props.state, panelRect.panel, tabNumber)
          }
          onCloseTab={(ev, tabNumber) =>
            handleClosedTab(ev, props.state, panelRect.panel, tabNumber)
          }
          onCloseWindow={(ev) =>
            handleCloseWindow(ev, props.state, panelRect.panel)
          }
          onMinimize={(ev) =>
            handleMinimize(ev, props.state, panelRect.panel)
          }
          onOpenMenu={(buttonRect) => openMenu(panelRect.panel, "panel", buttonRect)}
          onOpenTabsMenu={(buttonRect) => openMenu(panelRect.panel, "tabs", buttonRect)}
          onDragHeader={(ev, tabNumber) =>
            handleDraggedHeader(
              ev,
              props.state,
              layoutRef,
              rectRef,
              dockModifierRef,
              panelRect.panel,
              tabNumber
            )
          }
          onHidePanel={(ev, hidden) =>
            handleHiddenPanel(props.state, panelRect.panel, hidden)
          }
        />
      ))}

      {menu?.kind === "tabs" && (
        <StyledMenu
          style={{ left: menu.x + "px", top: menu.y + "px", transform: "translateX(-100%)" }}
          onMouseDown={(ev) => ev.stopPropagation()}
        >
          {menu.panel.contentList.map((content, tabNumber) => (
            <StyledMenuItem
              key={content.contentId}
              className={menu.panel.currentTabIndex === tabNumber ? "current" : undefined}
              onClick={() => {
                setMenu(null);
                handleClickedPanel(props.state, menu.panel, tabNumber);
              }}
            >
              {content.title || `Content ${content.contentId}`}
            </StyledMenuItem>
          ))}
        </StyledMenu>
      )}

      {menu?.kind === "panel" && (
        <StyledMenu
          style={{ left: menu.x + "px", top: menu.y + "px", transform: "translateX(-100%)" }}
          onMouseDown={(ev) => ev.stopPropagation()}
        >
          {props.onPopOut && (
            <StyledMenuItem
              onClick={(ev) => {
                setMenu(null);
                handlePopOut(ev, props.onPopOut, props.state, menu.panel);
              }}
            >
              Pop out to window
            </StyledMenuItem>
          )}
          {menuContent(menu.panel) && props.menuItems?.(menuContent(menu.panel)!).map((item, i) => (
            <StyledMenuItem
              key={"extra" + i}
              onClick={() => {
                setMenu(null);
                item.onClick();
              }}
            >
              {item.label}
            </StyledMenuItem>
          ))}
          <StyledMenuItem
            onClick={() => {
              setMenu(null);
              handleLockedPanel(props.state, menu.panel, !menu.panel.isLocked);
            }}
          >
            {menu.panel.isLocked ? "Unlock position" : "Lock position"}
          </StyledMenuItem>
          <StyledMenuItem
            onClick={() => {
              setMenu(null);
              handleHiddenPanel(props.state, menu.panel, true);
            }}
          >
            Hide header
          </StyledMenuItem>
        </StyledMenu>
      )}

      {layoutRef.current.content.map((layoutContent) => (
        <StyledContentRoot
          key={layoutContent.content.contentId}
          isCurrentTab={
            layoutContent.panel.currentTabIndex == layoutContent.tabIndex
          }
          isMinimized={layoutContent.layoutPanel.minimized}
          onMouseDown={() =>
            handleClickedPanel(props.state, layoutContent.panel, null)
          }
          style={{
            left: layoutContent.layoutPanel.rect.x + "px",
            top: layoutContent.layoutPanel.rect.y + tabHeight + "px",
            width: layoutContent.layoutPanel.rect.w + "px",
            height: layoutContent.layoutPanel.rect.h - tabHeight + "px",
            zIndex: layoutContent.layoutPanel.zIndex * 3 + 1,
          }}
        >
          <ContentHost
            layoutContent={layoutContent}
            setTitle={setTitle}
            setPreferredSize={setPreferredSize}
          />

          {layoutContent.panel.floating && !layoutContent.layoutPanel.minimized && (
            <StyledBottomRightResizeHandle
              size={resizeHandleSize}
              onMouseDown={(ev) => {
                handleClickedPanel(props.state, layoutContent.panel, null);
                handleDraggedEdge(
                  ev,
                  props.state,
                  layoutRef,
                  layoutContent.panel
                );
              }}
            />
          )}
        </StyledContentRoot>
      ))}

      {layoutRef.current.dividers.map((divider, i) => (
        <StyledDivider
          key={i}
          onMouseDown={(ev) => handleDraggedDivider(ev, props.state, divider)}
          style={{
            width: (divider.rect.w || dividerSize) + "px",
            height: (divider.rect.h || dividerSize) + "px",

            position: "absolute",
            left:
              divider.rect.x - (!divider.vertical ? dividerSize / 2 : 0) + "px",
            top:
              divider.rect.y - (divider.vertical ? dividerSize / 2 : 0) + "px",

            cursor: !divider.vertical ? "ew-resize" : "ns-resize",

            zIndex: 1,
            userSelect: "none",
          }}
        />
      ))}

      {props.state.ref.current.previewAnchor && (
        <div
          style={{
            position: "absolute",
            left: props.state.ref.current.previewAnchor.previewRect.x + "px",
            top: props.state.ref.current.previewAnchor.previewRect.y + "px",
            width:
              props.state.ref.current.previewAnchor.previewRect.w - 1 + "px",
            height:
              props.state.ref.current.previewAnchor.previewRect.h - 1 + "px",

            backgroundColor: "var(--dockable-overlayColor)",
            border: "2px solid var(--dockable-anchorColor)",
            boxSizing: "border-box",
            zIndex: 1000,
            pointerEvents: "none",
          }}
        />
      )}

      {props.state.ref.current.showAnchors &&
        layoutRef.current.anchors.map(
          (anchor, i) =>
            props.state.ref.current.draggedPanel !== anchor.panel && (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: anchor.x - anchorSize + "px",
                  top: anchor.y - anchorSize + "px",
                  width: anchorSize * 2 + "px",
                  height: anchorSize * 2 + "px",
                  borderRadius: "50%",
                  backgroundColor: "var(--dockable-anchorColor)",
                  opacity: 0.85,
                  boxShadow: "0 0 0 3px rgba(0,170,255,0.2)",
                  zIndex: 1001,
                  pointerEvents: "none",
                }}
              />
            )
        )}
    </StyledContainer>
  );
}

function handleDraggedDivider(
  ev: React.MouseEvent<HTMLDivElement, MouseEvent>,
  state: Dockable.RefState<Dockable.State>,
  divider: Dockable.Divider
) {
  ev.preventDefault();

  let latestX = ev.pageX;
  let latestY = ev.pageY;
  let rafId: number | null = null;

  const onMouseMove = (ev: MouseEvent) => {
    latestX = ev.pageX;
    latestY = ev.pageY;

    if (rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      divider.panel.splitSize = Math.max(
        0.05,
        Math.min(
          0.95,
          ((divider.vertical ? latestY : latestX) - divider.resizeMin) /
            (divider.resizeMax - divider.resizeMin)
        )
      );
      state.commit();
    });
  };

  const onMouseUp = () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("mouseup", onMouseUp);
  };

  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("mouseup", onMouseUp);
}

function handleDraggedEdge(
  ev: React.MouseEvent<HTMLDivElement, MouseEvent>,
  state: Dockable.RefState<Dockable.State>,
  layout: React.MutableRefObject<Dockable.Layout>,
  panel: Dockable.Panel
) {
  ev.preventDefault();
  ev.stopPropagation();

  const startMouseX = ev.pageX;
  const startMouseY = ev.pageY;

  const layoutPanel = layout.current.panelRects.find((p) => p.panel === panel)!;
  const startPanelRect = layoutPanel.rect;

  let latestX = startMouseX;
  let latestY = startMouseY;
  let rafId: number | null = null;

  const onMouseMove = (ev: MouseEvent) => {
    latestX = ev.pageX;
    latestY = ev.pageY;

    if (rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      panel.rect = new Dockable.Rect(
        startPanelRect.x,
        startPanelRect.y,
        Math.max(150, startPanelRect.w + latestX - startMouseX),
        Math.max(50, startPanelRect.h + latestY - startMouseY)
      );
      state.commit();
    });
  };

  const onMouseUp = () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("mouseup", onMouseUp);
  };

  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("mouseup", onMouseUp);
}

function handleDraggedHeader(
  ev: React.MouseEvent<HTMLDivElement, MouseEvent>,
  state: Dockable.RefState<Dockable.State>,
  layout: React.MutableRefObject<Dockable.Layout>,
  containerRect: React.MutableRefObject<Dockable.Rect>,
  dockModifier: React.MutableRefObject<DockModifier>,
  draggedPanel: Dockable.Panel,
  draggedTabIndex: number | null
) {
  ev.preventDefault();
  ev.stopPropagation();

  if (draggedPanel.isLocked) return;

  const startMouseX = ev.pageX;
  const startMouseY = ev.pageY;

  // Docking only happens while the dock modifier is held; without it a dragged
  // panel just floats. Undocking (dragging a docked panel out) needs no key.
  let dockHeld = isDockModifierHeld(ev, dockModifier.current);

  const layoutPanel = layout.current.panelRects.find(
    (p) => p.panel === draggedPanel
  )!;
  let startPanelRect = layoutPanel.rect;

  let dragLocked = true;
  let latestX = startMouseX;
  let latestY = startMouseY;
  let rafId: number | null = null;

  const scheduleDragFrame = () => {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;

      draggedPanel.rect = startPanelRect.displace(
        latestX - startMouseX,
        latestY - startMouseY
      );

      state.ref.current.showAnchors = dockHeld;
      state.ref.current.previewAnchor = null;

      if (dockHeld) {
        let nearestDistSqr = 50 * 50;

        for (const anchor of layout.current.anchors) {
          if (anchor.panel === draggedPanel) continue;

          const xx = anchor.x - latestX;
          const yy = anchor.y - latestY;
          const distSqr = xx * xx + yy * yy;
          if (distSqr < nearestDistSqr) {
            nearestDistSqr = distSqr;
            state.ref.current.previewAnchor = anchor;
          }
        }
      }

      state.commit();
    });
  };

  // Pressing or releasing the modifier without moving the mouse still updates
  // the anchors and the preview.
  const onKeyChange = (ev: KeyboardEvent) => {
    const held = isDockModifierHeld(ev, dockModifier.current);
    if (held === dockHeld) return;
    dockHeld = held;
    if (!dragLocked) scheduleDragFrame();
  };

  const onMouseMove = (ev: MouseEvent) => {
    latestX = ev.pageX;
    latestY = ev.pageY;
    dockHeld = isDockModifierHeld(ev, dockModifier.current);

    // Start dragging only when mouse moves far enough — run immediately (no RAF)
    if (
      dragLocked &&
      (Math.abs(latestX - startMouseX) > 10 ||
        Math.abs(latestY - startMouseY) > 10)
    ) {
      dragLocked = false;

      const floatingRect = new Dockable.Rect(
        latestX -
          Math.min(draggedPanel.preferredWidth / 2, latestX - startPanelRect.x),
        latestY - (latestY - startPanelRect.y),
        draggedPanel.preferredWidth,
        draggedPanel.preferredHeight
      );

      if (draggedTabIndex !== null && draggedPanel.contentList.length > 1) {
        const content = draggedPanel.contentList[draggedTabIndex];
        Dockable.removeContent(
          state.ref.current,
          draggedPanel,
          content.contentId
        );

        draggedPanel = Dockable.makePanel(state.ref.current);
        Dockable.addContent(state.ref.current, draggedPanel, content);

        Dockable.coallesceEmptyPanels(state.ref.current);

        draggedPanel.rect = startPanelRect = floatingRect;
      } else if (!draggedPanel.floating) {
        const contents = [...draggedPanel.contentList];
        const originalTabIndex = draggedPanel.currentTabIndex;
        for (const content of contents)
          Dockable.removeContent(
            state.ref.current,
            draggedPanel,
            content.contentId
          );

        draggedPanel = Dockable.makePanel(state.ref.current);
        for (const content of contents)
          Dockable.addContent(state.ref.current, draggedPanel, content);

        draggedPanel.currentTabIndex = originalTabIndex;
        Dockable.coallesceEmptyPanels(state.ref.current);

        draggedPanel.rect = startPanelRect = floatingRect;
      }

      state.ref.current.draggedPanel = draggedPanel;
      state.ref.current.showAnchors = dockHeld;
      state.commit();
    }

    // Handle actual dragging with RAF throttle
    if (!dragLocked) scheduleDragFrame();
  };

  const onMouseUp = (ev: MouseEvent) => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("mouseup", onMouseUp);
    window.removeEventListener("keydown", onKeyChange);
    window.removeEventListener("keyup", onKeyChange);

    dockHeld = isDockModifierHeld(ev, dockModifier.current);
    if (dockHeld && state.ref.current.previewAnchor) {
      Dockable.dock(
        state.ref.current,
        draggedPanel,
        state.ref.current.previewAnchor.panel,
        state.ref.current.previewAnchor.mode
      );
    }

    Dockable.clampFloatingPanels(state.ref.current, containerRect.current);
    state.ref.current.draggedPanel = null;
    state.ref.current.showAnchors = false;
    state.ref.current.previewAnchor = null;
    state.commit();
  };

  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("mouseup", onMouseUp);
  window.addEventListener("keydown", onKeyChange);
  window.addEventListener("keyup", onKeyChange);
}

function handleClickedPanel(
  state: Dockable.RefState<Dockable.State>,
  clickedPanel: Dockable.Panel,
  tabNumber: number | null
) {
  if (tabNumber !== null) {
    clickedPanel.currentTabIndex = tabNumber;
  }

  Dockable.setPanelActiveAndBringToFront(state.ref.current, clickedPanel);
  state.commit();
}

function handleClosedTab(
  ev: React.MouseEvent<HTMLButtonElement, MouseEvent>,
  state: Dockable.RefState<Dockable.State>,
  panel: Dockable.Panel,
  tabNumber: number
) {
  ev.preventDefault();

  const content = panel.contentList[tabNumber];
  Dockable.removeContent(state.ref.current, panel, content.contentId);
  Dockable.coallesceEmptyPanels(state.ref.current);
  state.commit();
}

function handleCloseWindow(
  ev: React.MouseEvent<HTMLButtonElement, MouseEvent>,
  state: Dockable.RefState<Dockable.State>,
  panel: Dockable.Panel
) {
  ev.preventDefault();

  Dockable.closePanel(state.ref.current, panel);
  state.commit();
}

function handleMinimize(
  ev: React.MouseEvent<HTMLButtonElement, MouseEvent>,
  state: Dockable.RefState<Dockable.State>,
  panel: Dockable.Panel
) {
  ev.preventDefault();

  Dockable.minimizePanel(state.ref.current, panel);
  state.commit();
}

/** An extra entry of a panel's ⋯ header menu (Container's menuItems). */
export interface ContainerMenuItem {
  label: string;
  onClick: () => void;
}

function menuContent(panel: Dockable.Panel): Dockable.Content | undefined {
  return panel.contentList[panel.currentTabIndex];
}

function handlePopOut(
  ev: React.MouseEvent<HTMLButtonElement, MouseEvent>,
  onPopOut:
    | ((
        element: Dockable.ContentElement,
        title: string,
        contentId: Dockable.ContentId
      ) => void)
    | undefined,
  state: Dockable.RefState<Dockable.State>,
  panel: Dockable.Panel
) {
  ev.preventDefault();

  if (!onPopOut) return;

  const content = panel.contentList[panel.currentTabIndex];
  if (!content) return;

  onPopOut(content.element, content.title, content.contentId);

  Dockable.removeContent(state.ref.current, panel, content.contentId);
  Dockable.coallesceEmptyPanels(state.ref.current);
  state.commit();
}

function handleHiddenPanel(
  state: Dockable.RefState<Dockable.State>,
  panel: Dockable.Panel,
  hidden: boolean
) {
  panel.isHeaderHidden = hidden;
  state.commit();
}

function handleLockedPanel(
  state: Dockable.RefState<Dockable.State>,
  panel: Dockable.Panel,
  locked: boolean
) {
  panel.isLocked = locked;
  state.commit();
}
