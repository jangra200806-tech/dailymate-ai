"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  ArrowRight,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Check,
  ChevronDown,
  CircleAlert,
  LoaderCircle,
  LockKeyhole,
  X,
} from "lucide-react";

import {
  DEFAULT_ENERGY,
  DEFAULT_END_TIME,
  DEFAULT_START_TIME,
  END_TIME_OPTIONS,
  MAX_NOTES_LENGTH,
  MAX_PRIORITY_LENGTH,
  MIN_WINDOW_MINUTES,
  SAMPLE_REQUEST,
  START_TIME_OPTIONS,
  formatDuration,
  isPlanResponse,
  isRecord,
  minutesToTime,
  planToPlainText,
  timeToMinutes,
  type EnergyLevel,
  type PlanRequest,
  type PlanResponse,
} from "@/lib/plan";

import { PlanResult } from "./plan-result";

type PlannerProps = {
  sampleRequest: number;
};

type PriorityTuple = [string, string, string];

const PRIORITY_PLACEHOLDERS = [
  "e.g. Outline the client proposal",
  "e.g. Plan tomorrow's check-in",
  "e.g. Take a 30-minute walk",
] as const;

const ENERGY_OPTIONS = [
  {
    value: "low",
    label: "Low",
    hint: "Gentle pace",
    icon: BatteryLow,
  },
  {
    value: "steady",
    label: "Steady",
    hint: "Balanced focus",
    icon: BatteryMedium,
  },
  {
    value: "high",
    label: "High",
    hint: "Deep momentum",
    icon: BatteryFull,
  },
] as const;

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
}

export function Planner({ sampleRequest }: PlannerProps) {
  const [priorities, setPriorities] = useState<PriorityTuple>(["", "", ""]);
  const [startTime, setStartTime] = useState(DEFAULT_START_TIME);
  const [endTime, setEndTime] = useState(DEFAULT_END_TIME);
  const [energy, setEnergy] = useState<EnergyLevel>(DEFAULT_ENERGY);
  const [notes, setNotes] = useState("");

  const [result, setResult] = useState<PlanResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);
  const lastSampleNonceRef = useRef(0);
  const formRef = useRef<HTMLFormElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const priorityRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const generatePlan = useCallback(async (payload: PlanRequest) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const sequence = ++requestSeqRef.current;

    setIsLoading(true);
    setError(null);
    setFieldError(null);
    setCopied(false);

    try {
      const response = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      let data: unknown = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }

      if (sequence !== requestSeqRef.current) return;

      if (!response.ok) {
        const message =
          isRecord(data) && typeof data.error === "string"
            ? data.error
            : "We couldn't build your plan just now. Please try again.";
        throw new Error(message);
      }

      if (!isPlanResponse(data)) {
        throw new Error(
          "The planner sent back an unexpected response. Please try again.",
        );
      }

      setResult(data);

      if (window.matchMedia("(max-width: 960px)").matches) {
        window.requestAnimationFrame(() => {
          resultRef.current?.scrollIntoView({
            behavior: scrollBehavior(),
            block: "start",
          });
        });
      }
    } catch (caught) {
      if (controller.signal.aborted || sequence !== requestSeqRef.current) return;

      const message =
        caught instanceof Error && !(caught instanceof TypeError)
          ? caught.message
          : "We couldn't reach the planner. Check your connection and try again.";
      setError(message);
    } finally {
      if (sequence === requestSeqRef.current) setIsLoading(false);
    }
  }, []);

  const runSample = useCallback(() => {
    const sample: PlanRequest = {
      ...SAMPLE_REQUEST,
      priorities: [...SAMPLE_REQUEST.priorities],
    };

    setPriorities([
      sample.priorities[0] ?? "",
      sample.priorities[1] ?? "",
      sample.priorities[2] ?? "",
    ]);
    setStartTime(sample.startTime);
    setEndTime(sample.endTime);
    setEnergy(sample.energy);
    setNotes(sample.notes ?? "");

    void generatePlan(sample);
  }, [generatePlan]);

  // Triggered by the "See a sample plan" button in the hero.
  useEffect(() => {
    if (sampleRequest === 0 || sampleRequest === lastSampleNonceRef.current) return;
    lastSampleNonceRef.current = sampleRequest;
    runSample();
  }, [sampleRequest, runSample]);

  const endTimeOptions = useMemo(
    () =>
      END_TIME_OPTIONS.filter(
        (time) => timeToMinutes(time) - timeToMinutes(startTime) >= MIN_WINDOW_MINUTES,
      ),
    [startTime],
  );

  const durationLabel = useMemo(() => {
    const minutes = timeToMinutes(endTime) - timeToMinutes(startTime);
    return formatDuration(Math.max(0, minutes));
  }, [startTime, endTime]);

  const updatePriority = (index: number, value: string) => {
    setPriorities((current) => {
      const next: PriorityTuple = [...current];
      next[index] = value;
      return next;
    });
    if (index === 0 && fieldError) setFieldError(null);
  };

  const handleStartChange = (value: string) => {
    setStartTime(value);
    const startMinutes = timeToMinutes(value);
    if (timeToMinutes(endTime) - startMinutes < MIN_WINDOW_MINUTES) {
      const fallbackEnd = Math.min(startMinutes + 120, 23 * 60 + 30);
      setEndTime(minutesToTime(fallbackEnd));
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const cleaned = priorities
      .map((priority) => priority.trim())
      .filter((priority) => priority.length > 0);

    if (cleaned.length === 0) {
      setFieldError("Add at least one priority for the day.");
      setError(null);
      priorityRefs.current[0]?.focus();
      return;
    }

    if (timeToMinutes(endTime) - timeToMinutes(startTime) < MIN_WINDOW_MINUTES) {
      setError("Choose a time window of at least 30 minutes.");
      return;
    }

    const trimmedNotes = notes.trim();
    const payload: PlanRequest = {
      priorities: cleaned,
      startTime,
      endTime,
      energy,
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
    };

    void generatePlan(payload);
  };

  const handleCopy = async () => {
    if (!result) return;

    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(planToPlainText(result.plan));
      setCopied(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setError(
        "Couldn't copy automatically. Select the plan text and copy it manually.",
      );
    }
  };

  const handleEdit = () => {
    formRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
    priorityRefs.current[0]?.focus({ preventScroll: true });
  };

  return (
    <>
      <div className="planner-head">
        <div>
          <p className="eyebrow eyebrow-light">
            <span className="eyebrow-line" aria-hidden="true" />
            The planner
          </p>
          <h2 id="planner-title">
            <span className="title-line">
              Tell us what <br className="title-break" />
              kind of day
            </span>
            <em>you’re having.</em>
          </h2>
        </div>
        <p className="planner-intro">
          A few honest inputs are all it takes. We’ll shape a realistic rhythm
          around your priorities — and the energy you actually have.
        </p>
      </div>

      {error ? (
        <div className="planner-alert" role="alert">
          <CircleAlert size={17} aria-hidden="true" />
          <p>{error}</p>
          <button
            type="button"
            className="alert-dismiss"
            onClick={() => setError(null)}
            aria-label="Dismiss message"
          >
            <X size={15} />
          </button>
        </div>
      ) : null}

      <p className="sr-only" role="status" aria-live="polite">
        {!isLoading && result && !error ? "Your plan is ready." : ""}
      </p>

      <div className="planner-grid">
        <div className="form-card">
          <div className="panel-top">
            <p className="panel-label">
              <span>01</span>
              Your inputs
            </p>
            <span className="panel-hint">About 20 seconds</span>
          </div>

          <form
            ref={formRef}
            className="plan-form"
            onSubmit={handleSubmit}
            noValidate
            aria-busy={isLoading}
          >
            <fieldset className="field-group priority-group">
              <legend>
                <span className="field-title">What are your top priorities?</span>
                <span className="field-help">
                  Up to three. Put the one that matters most first.
                </span>
              </legend>

              <div className="priority-list">
                {priorities.map((value, index) => {
                  const showError = Boolean(fieldError) && index === 0;
                  return (
                    <label
                      className={`priority-field${showError ? " has-error" : ""}`}
                      key={index}
                    >
                      <span className="priority-number" aria-hidden="true">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="sr-only">
                        {index === 0 ? "Top priority" : `Priority ${index + 1} (optional)`}
                      </span>
                      <input
                        ref={(node) => {
                          priorityRefs.current[index] = node;
                        }}
                        type="text"
                        value={value}
                        onChange={(event) => updatePriority(index, event.target.value)}
                        placeholder={PRIORITY_PLACEHOLDERS[index]}
                        maxLength={MAX_PRIORITY_LENGTH}
                        autoComplete="off"
                        disabled={isLoading}
                        aria-required={index === 0}
                        aria-invalid={showError ? true : undefined}
                        aria-describedby={showError ? "priority-error" : undefined}
                      />
                      {index > 0 ? (
                        <span className="priority-optional">Optional</span>
                      ) : null}
                    </label>
                  );
                })}
              </div>

              {fieldError ? (
                <p className="field-error" id="priority-error">
                  {fieldError}
                </p>
              ) : null}
            </fieldset>

            <fieldset className="field-group">
              <legend>
                <span className="field-title">When are you free today?</span>
                <span className="field-help">
                  {durationLabel} of open space in this window.
                </span>
              </legend>

              <div className="time-grid">
                <label className="select-field">
                  <span className="select-label">Start</span>
                  <span className="select-wrap">
                    <select
                      value={startTime}
                      onChange={(event) => handleStartChange(event.target.value)}
                      disabled={isLoading}
                    >
                      {START_TIME_OPTIONS.map((time) => (
                        <option value={time} key={time}>
                          {time}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={15} aria-hidden="true" />
                  </span>
                </label>

                <span className="time-dash" aria-hidden="true">
                  to
                </span>

                <label className="select-field">
                  <span className="select-label">Finish</span>
                  <span className="select-wrap">
                    <select
                      value={endTime}
                      onChange={(event) => setEndTime(event.target.value)}
                      disabled={isLoading}
                    >
                      {endTimeOptions.map((time) => (
                        <option value={time} key={time}>
                          {time}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={15} aria-hidden="true" />
                  </span>
                </label>
              </div>
            </fieldset>

            <fieldset className="field-group">
              <legend>
                <span className="field-title">How’s your energy today?</span>
                <span className="field-help">We’ll match the pace to how you feel.</span>
              </legend>

              <div className="energy-grid">
                {ENERGY_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const selected = energy === option.value;
                  return (
                    <label
                      className={`energy-option${selected ? " is-selected" : ""}`}
                      key={option.value}
                    >
                      <input
                        type="radio"
                        name="energy"
                        value={option.value}
                        checked={selected}
                        onChange={() => setEnergy(option.value)}
                        disabled={isLoading}
                        className="sr-only"
                      />
                      <span className="energy-option-icon" aria-hidden="true">
                        <Icon size={18} />
                      </span>
                      <span className="energy-option-text">
                        <strong>{option.label}</strong>
                        <small>{option.hint}</small>
                      </span>
                      <span className="energy-check" aria-hidden="true">
                        {selected ? <Check size={11} strokeWidth={3} /> : null}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <label className="field-group notes-group">
              <span className="field-title-row">
                <span className="field-title">Anything else to work around?</span>
                <span className="priority-optional">Optional</span>
              </span>
              <span className="field-help">
                Fixed commitments, a lunch break, or when you tend to lose focus.
              </span>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={3}
                maxLength={MAX_NOTES_LENGTH}
                placeholder="e.g. I have a call at 2pm and want to finish by 5."
                disabled={isLoading}
              />
              <span className="field-counter" aria-hidden="true">
                {notes.length}/{MAX_NOTES_LENGTH}
              </span>
            </label>

            <button type="submit" className="submit-button" disabled={isLoading}>
              <span>
                {isLoading
                  ? "Building your day…"
                  : result
                    ? "Rebuild my day"
                    : "Build my day"}
              </span>
              <span className="submit-icon" aria-hidden="true">
                {isLoading ? (
                  <LoaderCircle size={17} className="spin" />
                ) : (
                  <ArrowRight size={17} />
                )}
              </span>
            </button>

            <p className="form-privacy">
              <LockKeyhole size={13} aria-hidden="true" />
              No account, no saved history. Keep sensitive details out of your notes.
            </p>
          </form>
        </div>

        <PlanResult
          result={result}
          isLoading={isLoading}
          copied={copied}
          resultRef={resultRef}
          onCopy={() => {
            void handleCopy();
          }}
          onSample={runSample}
          onEdit={handleEdit}
        />
      </div>
    </>
  );
}
