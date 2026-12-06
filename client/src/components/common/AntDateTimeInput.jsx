import React, { useMemo } from "react";
import { DatePicker, TimePicker } from "antd";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";

dayjs.extend(customParseFormat);

export { dayjs };

export const DATE_FORMAT = "YYYY-MM-DD";
export const TIME_FORMAT = "HH:mm";
export const DATETIME_FORMAT = "YYYY-MM-DD HH:mm";
export const MONTH_FORMAT = "YYYY-MM";

export function toDayjsValue(val, type = "date") {
  if (val === null || val === undefined || val === "") return null;
  if (dayjs.isDayjs(val)) return val.isValid() ? val : null;
  if (val instanceof Date) {
    const d = dayjs(val);
    return d.isValid() ? d : null;
  }

  const str = String(val).trim();
  if (!str) return null;

  if (type === "time") {
    const parsed = dayjs(str, ["HH:mm:ss", "HH:mm", "H:mm", "hh:mm A", "h:mm A"], true);
    if (parsed.isValid()) return parsed;
    const fallback = dayjs(`2000-01-01 ${str}`);
    return fallback.isValid() ? fallback : null;
  }

  if (type === "month") {
    const parsed = dayjs(str, ["YYYY-MM", "YYYY-MM-DD"], true);
    if (parsed.isValid()) return parsed;
    const fallback = dayjs(str);
    return fallback.isValid() ? fallback : null;
  }

  if (type === "datetime-local") {
    const parsed = dayjs(
      str,
      ["YYYY-MM-DDTHH:mm:ss", "YYYY-MM-DDTHH:mm", "YYYY-MM-DD HH:mm:ss", "YYYY-MM-DD HH:mm"],
      true
    );
    if (parsed.isValid()) return parsed;
    const fallback = dayjs(str);
    return fallback.isValid() ? fallback : null;
  }

  if (type === "date" && /^\d{4}-\d{2}-\d{2}/.test(str)) {
    const parsed = dayjs(str.slice(0, 10), DATE_FORMAT, true);
    if (parsed.isValid()) return parsed;
  }

  const fallback = dayjs(str);
  return fallback.isValid() ? fallback : null;
}

export function formatPickerOutput(d, type = "date") {
  if (!d || !d.isValid()) return "";
  switch (type) {
    case "time":
      return d.format(TIME_FORMAT);
    case "datetime-local":
      return d.format("YYYY-MM-DDTHH:mm");
    case "month":
      return d.format(MONTH_FORMAT);
    case "week":
      return d.format("YYYY-wo");
    case "quarter":
      return d.format("YYYY-[Q]Q");
    case "year":
      return d.format("YYYY");
    case "date":
    default:
      return d.format(DATE_FORMAT);
  }
}

export const PickerWithType = ({ type = "date", onChange, ...rest }) => {
  if (type === "time") {
    return <TimePicker onChange={onChange} {...rest} />;
  }
  if (type === "date") {
    return <DatePicker onChange={onChange} {...rest} />;
  }
  return <DatePicker picker={type} onChange={onChange} {...rest} />;
};

/**
 * Drop-in Ant Design DatePicker / TimePicker replacement for native <input type="date|time|datetime-local|month|week">.
 * Accepts string values (YYYY-MM-DD, HH:mm, etc.), min/max or minDate/maxDate, and emits synthetic { target: { name, id, value, type } } events.
 */
export default function AntDateTimeInput({
  type = "date",
  value,
  defaultValue,
  onChange,
  min,
  max,
  minDate,
  maxDate,
  name,
  id,
  className = "",
  style,
  disabled = false,
  readOnly = false,
  required = false,
  placeholder,
  allowClear,
  onBlur,
  onFocus,
  onKeyDown,
  "aria-label": ariaLabel,
  title,
  autoFocus,
}) {
  const parsedValue = useMemo(() => toDayjsValue(value, type), [value, type]);
  const parsedDefault = useMemo(() => toDayjsValue(defaultValue, type), [defaultValue, type]);
  const parsedMin = useMemo(() => toDayjsValue(minDate ?? min, type), [minDate, min, type]);
  const parsedMax = useMemo(() => toDayjsValue(maxDate ?? max, type), [maxDate, max, type]);

  const hasExplicitWidth = /\bw-(?:\d+|auto|fit|px|\[[^\]]+\])/.test(className) && !/\bw-full\b/.test(className);
  const mergedStyle = {
    ...(hasExplicitWidth ? {} : { width: "100%" }),
    ...style,
  };

  const handleChange = (dateObj) => {
    if (typeof onChange !== "function") return;
    const formatted = formatPickerOutput(dateObj, type);
    onChange({
      target: {
        name,
        id,
        value: formatted,
        type,
      },
      currentTarget: {
        name,
        id,
        value: formatted,
        type,
      },
    });
  };

  const sharedProps = {
    id,
    name,
    disabled,
    inputReadOnly: readOnly,
    open: readOnly ? false : undefined,
    allowClear: allowClear !== undefined ? allowClear : !readOnly && !required && !disabled,
    placeholder,
    onChange: handleChange,
    onBlur,
    onFocus,
    onKeyDown,
    "aria-label": ariaLabel,
    title,
    autoFocus,
    className: `ant-omnisuite-picker ${className}`.trim(),
    style: mergedStyle,
    ...(value !== undefined ? { value: parsedValue } : {}),
    ...(defaultValue !== undefined && value === undefined ? { defaultValue: parsedDefault } : {}),
  };

  if (type === "time") {
    return (
      <TimePicker
        {...sharedProps}
        format={TIME_FORMAT}
        needConfirm={false}
      />
    );
  }

  if (type === "datetime-local") {
    return (
      <DatePicker
        {...sharedProps}
        showTime={{ format: TIME_FORMAT }}
        format={DATETIME_FORMAT}
        minDate={parsedMin || undefined}
        maxDate={parsedMax || undefined}
        needConfirm={false}
      />
    );
  }

  if (type === "month" || type === "week" || type === "quarter" || type === "year") {
    return (
      <DatePicker
        {...sharedProps}
        picker={type}
        format={type === "month" ? MONTH_FORMAT : undefined}
        minDate={parsedMin || undefined}
        maxDate={parsedMax || undefined}
      />
    );
  }

  return (
    <DatePicker
      {...sharedProps}
      format={DATE_FORMAT}
      minDate={parsedMin || undefined}
      maxDate={parsedMax || undefined}
    />
  );
}
