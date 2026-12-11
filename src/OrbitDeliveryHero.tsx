import {
  Component,
  ErrorInfo,
  ReactNode,
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
} from "react";
import { AssetBaseContext } from "./assets";
import { createMotion } from "./motion";

const PlanetScene = lazy(() => import("./PlanetScene"));

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 12h15m-6-6 6 6-6 6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

class SceneBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    console.error("3D scene failed:", error);
  }

  render() {
    return this.state.failed ? (
      <div className="scene-fallback">
        <p>We couldn’t load this little world.</p>
        <button onClick={() => location.reload()}>Try again</button>
      </div>
    ) : (
      this.props.children
    );
  }
}

const stories: Record<string, { title: string; paragraphs: string[] }> = {
  "How it works": {
    title: "From your doorstep to theirs.",
    paragraphs: [
      "Every delivery begins with something worth sending. Load the trailer with care, set the route, and let the journey begin.",
      "Our heavy-duty rig brings that journey to life. Turn the globe on X and Y and watch the semi-truck steer and articulate across every horizon.",
    ],
  },
  "For business": {
    title: "Your fleet. On the move.",
    paragraphs: [
      "Orders heading out. Freight coming in. A reliable logistics experience connects both sides of your supply chain.",
      "Orbit Delivery puts precision engineering and dependable freight haulage at the heart of every mile.",
    ],
  },
  "Our story": {
    title: "Every mile brings us closer.",
    paragraphs: [
      "A shipment bound for another coast. Inventory a team has been waiting for. Essential cargo, delivered right on time.",
      "Orbit Delivery is built around a simple idea: what we haul matters, and so does how we get it there.",
    ],
  },
};

function OrbitDeliveryContent() {
  const motion = useRef(createMotion());
  const interaction = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [visible, setVisible] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [sceneMounted, setSceneMounted] = useState(false);
  const [auto, setAuto] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [ready, setReady] = useState(false);
  const [story, setStory] = useState<string | null>(null);
  const [prototype, setPrototype] = useState(false);

  useEffect(() => {
    setTabVisible(!document.hidden);
    setPrototype(new URLSearchParams(location.search).has("prototype"));
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(query.matches);
    change();
    query.addEventListener("change", change);
    const onVisibility = () => {
      setTabVisible(!document.hidden);
      if (document.hidden) {
        motion.current.dragging = false;
        drag.current = null;
        setDragging(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.01 },
    );
    if (interaction.current) observer.observe(interaction.current);
    return () => {
      query.removeEventListener("change", change);
      document.removeEventListener("visibilitychange", onVisibility);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    let frame = 0;
    let timeout = 0;
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        timeout = window.setTimeout(() => setSceneMounted(true), 100);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timeout);
    };
  }, []);

  const release = (id: number) => {
    if (drag.current?.id !== id) return;
    drag.current = null;
    motion.current.dragging = false;
    motion.current.lastInteraction = motion.current.time;
    setDragging(false);
  };

  const toggleMotion = () => {
    const next = !auto;
    setAuto(next);
    const m = motion.current;
    m.dragging = false;
    if (drag.current && interaction.current?.hasPointerCapture(drag.current.id)) {
      interaction.current.releasePointerCapture(drag.current.id);
    }
    drag.current = null;
    setDragging(false);
    m.planetVelocity = m.pitchVelocity = 0;
    m.dragTarget = m.planetAngle;
    m.pitchTarget = m.pitchAngle;
    if (next) m.lastInteraction = m.time - 4;
  };

  const nudge = (direction: number) => {
    if (!auto) return;
    motion.current.planetVelocity += direction * 0.65;
    motion.current.lastInteraction = motion.current.time;
  };

  const explore = () => {
    interaction.current?.focus({ preventScroll: true });
    if (window.innerWidth < 760) {
      interaction.current?.scrollIntoView({
        behavior: reduced ? "instant" : "smooth",
        block: "center",
      });
    }
    if (!reduced) nudge(1);
  };

  const greetTruck = () => {
    interaction.current?.focus({ preventScroll: true });
    if (window.innerWidth < 760) {
      interaction.current?.scrollIntoView({
        behavior: reduced ? "instant" : "smooth",
        block: "center",
      });
    }
    toggleMotion();
  };

  return (
    <div className={`page ${prototype ? "prototype" : ""}`}>
      <header className="site-header">
        <a href="./" className="wordmark" aria-label="Orbit Delivery home">
          <svg viewBox="0 0 38 38" aria-hidden="true">
            <defs>
              <radialGradient id="logo-light" cx="30%" cy="22%">
                <stop stopColor="#439c57" />
                <stop offset="0.55" stopColor="#1b6331" />
                <stop offset="1" stopColor="#0b3017" />
              </radialGradient>
            </defs>
            <circle cx="22" cy="16" r="14" fill="url(#logo-light)" />
            <circle cx="10" cy="27" r="7.5" fill="#58b95b" />
            <rect x="20" y="15" width="14" height="2.4" rx="1.2" fill="#f7fbf4" opacity=".9" />
          </svg>
          <span className="brand-type">
            orbit<small>delivery</small>
          </span>
        </a>
        <nav aria-label="Main navigation">
          <button onClick={explore}>Delivery</button>
          {["How it works", "For business", "Our story"].map((item) => (
            <button key={item} onClick={() => setStory(item)}>
              {item}
            </button>
          ))}
        </nav>
        <button className="header-cta" onClick={greetTruck}>
          {auto ? "Inspect truck" : "Resume route"}
        </button>
      </header>
      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow">Good things, on their way</p>
            <h1 id="hero-title">
              Good things.
              <br />
              Delivered
              <br />
              <em>with care.</em>
            </h1>
            <p className="hero-description">
              Freight, parcels, and a little peace of mind.
              <br className="desktop-break" /> From your loading dock to theirs.
            </p>
            <button className="explore-button" onClick={greetTruck}>
              {auto ? "Meet your truck" : "Keep rolling"} <Arrow />
            </button>
          </div>
          <div className="visual-column">
            <div
              ref={interaction}
              id="planet"
              className={`planet-stage ${dragging ? "dragging" : ""}`}
              tabIndex={0}
              role="group"
              aria-roledescription="interactive 3D planet"
              aria-label="Rotate the planet"
              aria-describedby="planet-instructions"
              onPointerDown={(event) => {
                if (!auto || !event.isPrimary || event.button !== 0) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                drag.current = {
                  id: event.pointerId,
                  x: event.clientX,
                  y: event.clientY,
                };
                const m = motion.current;
                m.dragTarget = m.planetAngle;
                m.pitchTarget = m.pitchAngle;
                m.dragging = true;
                m.lastInteraction = m.time;
                setDragging(true);
              }}
              onPointerMove={(event) => {
                if (!auto || drag.current?.id !== event.pointerId) return;
                const dx = event.clientX - drag.current.x;
                const dy = event.clientY - drag.current.y;
                const sensitivity = 5 / Math.max(280, event.currentTarget.clientWidth);
                const m = motion.current;
                m.dragTarget = Math.max(
                  m.planetAngle - 0.5,
                  Math.min(m.planetAngle + 0.5, m.dragTarget + dx * sensitivity),
                );
                m.pitchTarget = Math.max(
                  m.pitchAngle - 0.4,
                  Math.min(m.pitchAngle + 0.4, m.pitchTarget + dy * sensitivity * 0.7),
                );
                drag.current.x = event.clientX;
                drag.current.y = event.clientY;
                m.lastInteraction = m.time;
              }}
              onPointerUp={(event) => release(event.pointerId)}
              onPointerCancel={(event) => release(event.pointerId)}
              onLostPointerCapture={(event) => release(event.pointerId)}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                  event.preventDefault();
                  nudge(event.key === "ArrowRight" ? 1 : -1);
                }
                if (auto && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
                  event.preventDefault();
                  motion.current.pitchVelocity += event.key === "ArrowDown" ? 0.4 : -0.4;
                  motion.current.lastInteraction = motion.current.time;
                }
                if (event.key === " ") {
                  event.preventDefault();
                  if (!event.repeat) toggleMotion();
                }
              }}
            >
              {sceneMounted && (
                <SceneBoundary>
                  <Suspense fallback={null}>
                    <PlanetScene
                      motion={motion}
                      active={visible && tabVisible && !story}
                      auto={auto}
                      reduced={reduced}
                      prototype={prototype}
                      onReady={setReady}
                    />
                  </Suspense>
                </SceneBoundary>
              )}
              {!ready && (
                <div className="loading" role="status">
                  <span />
                  Your little world is taking shape…
                </div>
              )}
            </div>
          </div>
          <div
            className={`planet-caption ${dragging ? "is-dragging" : ""}`}
            aria-hidden="true"
          >
            <p>
              {!auto ? "Press Start" : dragging ? "Good things." : "Drag to turn"}
              <br />
              {!auto ? "to keep moving" : dragging ? "On their way." : "the world"}
            </p>
            <svg viewBox="0 0 180 165" fill="none">
              <path
                d="M161 148C137 82 103 39 28 14m0 0 6 16m-6-16 19-2"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <p id="planet-instructions" className="sr-only">
            Drag in any direction, or use the arrow keys, to rotate the 3D planet. Space
            pauses the planet and turns the delivery truck to face you; press again to
            start. Rotation is locked while paused. On touch screens, swipe outside the
            planet to scroll the page.
          </p>
          <div className="cloud-bank" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <p className="footer-left">
          Small parcels
          <br />
          Big possibilities
        </p>
        <button
          className="motion-button"
          onClick={toggleMotion}
          aria-pressed={!auto}
          aria-label={auto ? "Pause and greet the truck" : "Start moving"}
        >
          {auto ? (
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M7 5v10m6-10v10" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          ) : (
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m7 4 8 6-8 6Z" fill="currentColor" />
            </svg>
          )}
          <span>{auto ? "Pause" : "Start"}</span>
        </button>
        <p className="footer-right">
          A little
          <br />
          closer
          <br />
          to you
        </p>
      </footer>
      {prototype && (
        <aside className="prototype-label">
          Movement prototype <a href="./">View finished scene ↗</a>
        </aside>
      )}
      {story && <StoryDialog story={story} onClose={() => setStory(null)} />}
    </div>
  );
}

function StoryDialog({ story, onClose }: { story: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    return () => {
      if (node.open) node.close();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="about-dialog"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button className="close-dialog" aria-label="Close" onClick={onClose}>
        ×
      </button>
      <span className="eyebrow">{story}</span>
      <h2>{stories[story].title}</h2>
      {stories[story].paragraphs.map((p) => (
        <p key={p}>{p}</p>
      ))}
      <button className="explore-button" onClick={onClose}>
        Meet our world <Arrow />
      </button>
    </dialog>
  );
}

export interface OrbitDeliveryHeroProps {
  theme?: "auto" | "light" | "dark";
  assetBaseUrl?: string;
}

export default function OrbitDeliveryHero({
  theme = "auto",
  assetBaseUrl = "https://cdn.jsdelivr.net/gh/fadeichev2121/planet@b3f70fbf4b577845b1d9d5947c9410fb4d925dae",
}: OrbitDeliveryHeroProps) {
  return (
    <AssetBaseContext.Provider value={assetBaseUrl.replace(/\/$/, "") + "/"}>
      <div className="orbit-delivery" data-theme={theme}>
        <OrbitDeliveryContent />
      </div>
    </AssetBaseContext.Provider>
  );
}
