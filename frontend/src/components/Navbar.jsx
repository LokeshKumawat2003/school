import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';

export default function Navbar() {
  const inputId = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState({ lectures: [], assignments: [], exams: [] });
  const navigate = useNavigate();
  const blurTimerRef = useRef(null);

  const normalized = useMemo(() => query.trim().toLowerCase(), [query]);

  useEffect(() => {
    if (!open) return;
    if (!normalized) return;

    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        setLoading(true);
        const [lec, asg, ex] = await Promise.all([
          api.lectures.list(),
          api.assignments.list(),
          api.exams.list(),
        ]);

        if (cancelled) return;

        const lectureList = (lec?.lectures || []).filter((l) => {
          const hay = `${l?.title || ''} ${l?.classBatch?.name || ''} ${l?.teacher?.name || ''}`.toLowerCase();
          return hay.includes(normalized);
        });
        const assignmentList = (asg?.assignments || []).filter((a) => {
          const hay = `${a?.title || ''} ${a?.classBatch?.name || ''} ${a?.teacher?.name || ''}`.toLowerCase();
          return hay.includes(normalized);
        });
        const examList = (ex?.exams || []).filter((e) => {
          const hay = `${e?.title || ''} ${e?.classBatch?.name || ''} ${e?.teacher?.name || ''}`.toLowerCase();
          return hay.includes(normalized);
        });

        setResults({
          lectures: lectureList.slice(0, 5),
          assignments: assignmentList.slice(0, 5),
          exams: examList.slice(0, 5),
        });
      } catch {
        if (!cancelled) setResults({ lectures: [], assignments: [], exams: [] });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [normalized, open]);

  function go(path) {
    const q = query.trim();
    navigate(q ? `${path}?q=${encodeURIComponent(q)}` : path);
    setOpen(false);
  }

  function handleBlur() {
    blurTimerRef.current = setTimeout(() => setOpen(false), 120);
  }

  function handleFocus() {
    if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    setOpen(true);
  }

  return (
    <header className="top-navbar" role="banner">
      <div className="top-navbar-search">
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            if (!next.trim()) {
              setResults({ lectures: [], assignments: [], exams: [] });
              setLoading(false);
            }
          }}
          placeholder="Search…"
          className="top-navbar-search-input"
          autoComplete="off"
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={(e) => {
            if (e.key === 'Enter') go('/lectures');
            if (e.key === 'Escape') setOpen(false);
          }}
        />
      </div>
      <label className="top-navbar-search-label" htmlFor={inputId}>
          Search
        </label>

      {open && normalized && (
        <div className="top-navbar-results" role="listbox" aria-label="Search results">
          {loading && <div className="top-navbar-results-hint">Searching…</div>}

          {!loading && (
            <>
              <div className="top-navbar-results-section">
                <button type="button" className="top-navbar-results-title" onMouseDown={() => go('/lectures')}>
                  Lectures
                </button>
                {results.lectures.length === 0 ? (
                  <div className="top-navbar-results-empty">No lectures found</div>
                ) : (
                  results.lectures.map((l) => (
                    <button
                      key={l._id}
                      type="button"
                      className="top-navbar-result-item"
                      onMouseDown={() => go('/lectures')}
                    >
                      <strong>{l.title}</strong>
                      <span className="muted">{l.classBatch?.name || 'Class'}</span>
                    </button>
                  ))
                )}
              </div>

              <div className="top-navbar-results-section">
                <button type="button" className="top-navbar-results-title" onMouseDown={() => go('/assignments')}>
                  Assignments
                </button>
                {results.assignments.length === 0 ? (
                  <div className="top-navbar-results-empty">No assignments found</div>
                ) : (
                  results.assignments.map((a) => (
                    <button
                      key={a._id}
                      type="button"
                      className="top-navbar-result-item"
                      onMouseDown={() => go('/assignments')}
                    >
                      <strong>{a.title}</strong>
                      <span className="muted">{a.classBatch?.name || 'Class'}</span>
                    </button>
                  ))
                )}
              </div>

              <div className="top-navbar-results-section">
                <button type="button" className="top-navbar-results-title" onMouseDown={() => go('/exams')}>
                  Exams
                </button>
                {results.exams.length === 0 ? (
                  <div className="top-navbar-results-empty">No exams found</div>
                ) : (
                  results.exams.map((ex) => (
                    <button
                      key={ex._id}
                      type="button"
                      className="top-navbar-result-item"
                      onMouseDown={() => go('/exams')}
                    >
                      <strong>{ex.title}</strong>
                      <span className="muted">{ex.classBatch?.name || 'Class'}</span>
                    </button>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}
    </header>
  );
}

