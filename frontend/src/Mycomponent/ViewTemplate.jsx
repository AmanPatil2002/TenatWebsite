import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormHelperText,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  Add as AddIcon,
  Close as CloseIcon,
  CloudUploadOutlined,
  Delete as DeleteIcon,
  DeleteOutlineOutlined,
  Edit as EditIcon,
  ImageOutlined,
  Refresh as RefreshIcon,
} from "@mui/icons-material";
import { Link } from "react-router-dom";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/$/, "");

const TEMPLATES_URL = `${API_URL}/templates`;
const CATEGORIES_URL = `${API_URL}/categories`;
const THEMES_URL = `${API_URL}/theme`;
const PAGES_URL = `${API_URL}/pages`;
const IMAGE_UPLOAD_URL = `${API_URL}/uploads/ckeditor`;
const PAGES_PER_REQUEST = 100;

const getHeaders = () => {
  const token =
    localStorage.getItem("token") ||
    localStorage.getItem("authToken") ||
    localStorage.getItem("accessToken");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const getPayload = (response) =>
  response?.data?.data ?? response?.data?.template ?? response?.data;

const getArray = (response, keys = []) => {
  const data = response?.data;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  for (const key of keys) {
    if (Array.isArray(data?.[key])) return data[key];
    if (Array.isArray(data?.data?.[key])) return data.data[key];
  }
  return [];
};

const getTemplateId = (t) => t?.templateId ?? t?.id;
const getCategoryId = (t) =>
  t?.categoryId ?? t?.category?.categoryId ?? t?.category?.id ?? "";
const getId = (item) =>
  item?.id ?? item?.pagesId ?? item?.themeId ?? item?.categoryId;
const getPageCategoryId = (page) =>
  page?.categoryId ?? page?.category_id ?? page?.pageCategoryId ?? null;

const formatMoney = (value, currency = "INR") => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency || "INR"} ${new Intl.NumberFormat().format(amount)}`;
  }
};

function parsePhotos(photos) {
  if (Array.isArray(photos))
    return photos.filter((p) => typeof p === "string" && p.trim());
  if (typeof photos !== "string" || !photos.trim()) return [];
  try {
    const parsed = JSON.parse(photos);
    if (Array.isArray(parsed))
      return parsed.filter((p) => typeof p === "string" && p.trim());
    if (typeof parsed === "string" && parsed.trim()) return [parsed.trim()];
    return [];
  } catch {
    return /^https?:\/\/\S+$/i.test(photos.trim()) ? [photos.trim()] : [];
  }
}

const pagesToMap = (templatePages) => {
  const map = {};
  for (const p of templatePages || []) {
    const id = String(p.pagesId ?? p.id ?? "");
    if (!id) continue;
    map[id] = {
      isDefault:
        p.isDefault === true || p.isDefault === 1 || p.isDefault === "1"
          ? 1
          : 0,
      sortOrder: Number(p.sortOrder ?? 0),
    };
  }
  return map;
};

const themeIdsFromTemplate = (templateThemes) =>
  (templateThemes || [])
    .map((t) => String(t.themeId ?? t.id ?? ""))
    .filter(Boolean);

const defaultThemeIdFromTemplate = (templateThemes) => {
  const def = (templateThemes || []).find(
    (t) => t.isDefault === true || t.isDefault === 1 || t.isDefault === "1",
  );
  return def ? String(def.themeId ?? def.id ?? "") : "";
};

const EMPTY_FORM = {
  name: "",
  categoryId: "",
  language: "",
  shortDescription: "",
  description: "",
  thumbnailUrl: "",
  photos: [],
  price: "",
  currency: "INR",
  validityDays: "365",
  status: "draft",
  themeIds: [],
  defaultThemeId: "",
  pages: {},
};

/* Converts a template object from the API into the edit-form shape */
const templateToForm = (t) => ({
  name: t.name ?? "",
  categoryId: String(getCategoryId(t) ?? ""),
  language: t.language ?? "",
  shortDescription: t.shortDescription ?? "",
  description: t.description ?? "",
  thumbnailUrl: t.thumbnailUrl ?? "",
  photos: parsePhotos(t.photos),
  price:
    t.price !== null && t.price !== undefined && t.price !== ""
      ? String(Number(t.price))
      : "",
  currency: "INR",
  validityDays: String(t.validityDays ?? 365),
  status: t.status ?? "draft",
  themeIds: themeIdsFromTemplate(t.themes),
  defaultThemeId: defaultThemeIdFromTemplate(t.themes),
  pages: pagesToMap(t.pages),
});

/* ------------------------------- Validation -------------------------------- */

const LIMITS = {
  name: { min: 3, max: 150 },
  language: { min: 2, max: 50 },
  shortDescription: { min: 10, max: 300 },
  description: { min: 30, max: 5000 },
  price: { max: 10000000 },
  validityDays: { min: 1, max: 365 },
};

const STATUS_OPTIONS = ["draft", "published", "archived"];

const isValidHttpUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const validateText = (label, value, { min, max }) => {
  const text = String(value ?? "").trim();
  if (!text) return `${label} is required.`;
  if (text.length < min) return `${label} must be at least ${min} characters.`;
  if (text.length > max) return `${label} must be at most ${max} characters.`;
  return "";
};

/* Returns { fieldName: "error message" }. Empty object = valid. */
const validateForm = (form) => {
  const errors = {};

  const nameError = validateText("Template name", form.name, LIMITS.name);
  if (nameError) errors.name = nameError;

  if (!form.categoryId) errors.categoryId = "Please select a category.";

  const languageError = validateText(
    "Language",
    form.language,
    LIMITS.language,
  );
  if (languageError) {
    errors.language = languageError;
  } else if (!/^[\p{L}\s,/&()-]+$/u.test(form.language.trim())) {
    errors.language =
      "Language can contain only letters, spaces and , / & ( ) -";
  }

  const shortError = validateText(
    "Short description",
    form.shortDescription,
    LIMITS.shortDescription,
  );
  if (shortError) errors.shortDescription = shortError;

  const descriptionError = validateText(
    "Description",
    form.description,
    LIMITS.description,
  );
  if (descriptionError) errors.description = descriptionError;

  const thumbnail = String(form.thumbnailUrl || "").trim();
  if (!thumbnail) {
    errors.thumbnailUrl = "Thumbnail URL is required.";
  } else if (!isValidHttpUrl(thumbnail)) {
    errors.thumbnailUrl = "Enter a valid URL starting with http:// or https://";
  }

  if (parsePhotos(form.photos).length < 1) {
    errors.photos = "Please upload at least one photo.";
  }

  const priceText = String(form.price ?? "").trim();
  if (priceText === "") {
    errors.price = "Price is required.";
  } else if (!Number.isFinite(Number(priceText)) || Number(priceText) <= 0) {
    errors.price = "Price must be greater than 0.";
  } else if (!/^\d+(\.\d{1,2})?$/.test(priceText)) {
    errors.price = "Price can have at most 2 decimal places.";
  } else if (Number(priceText) > LIMITS.price.max) {
    errors.price = `Price cannot exceed ${LIMITS.price.max.toLocaleString("en-IN")}.`;
  }

  const currency = String(form.currency ?? "").trim();
  if (!currency) {
    errors.currency = "Currency is required.";
  } else if (!/^[A-Za-z]{3}$/.test(currency)) {
    errors.currency = "Use a 3-letter currency code, e.g. INR.";
  }

  const validityText = String(form.validityDays ?? "").trim();
  if (validityText === "") {
    errors.validityDays = "Validity is required.";
  } else if (!/^\d+$/.test(validityText)) {
    errors.validityDays = "Validity must be a whole number of days.";
  } else if (
    Number(validityText) < LIMITS.validityDays.min ||
    Number(validityText) > LIMITS.validityDays.max
  ) {
    errors.validityDays = `Validity must be between ${LIMITS.validityDays.min} and ${LIMITS.validityDays.max} days.`;
  }

  if (!form.themeIds.length) {
    errors.themeIds = "Please select at least one theme.";
  } else if (
    !form.defaultThemeId ||
    !form.themeIds.map(String).includes(String(form.defaultThemeId))
  ) {
    errors.defaultThemeId = "Please choose a default theme.";
  }

  const pageEntries = Object.values(form.pages || {});
  if (!pageEntries.length) {
    errors.pages = "Please select at least one page.";
  } else if (
    form.status === "published" &&
    !pageEntries.some((p) => p.isDefault === 1)
  ) {
    errors.pages = "Published templates need at least one default page.";
  }

  if (!form.status) {
    errors.status = "Please select a status.";
  } else if (!STATUS_OPTIONS.includes(form.status)) {
    errors.status = "Invalid status.";
  }

  return errors;
};

/* ------------------------------- UI helpers ------------------------------- */

function SectionTitle({ children, hint }) {
  return (
    <Box sx={{ mb: 1.5 }}>
      <Typography component="h3" variant="subtitle2" fontWeight={700}>
        {children}
      </Typography>
      {hint && (
        <Typography variant="caption" color="text.secondary">
          {hint}
        </Typography>
      )}
    </Box>
  );
}

function StatusChip({ status }) {
  const normalizedStatus = status || "draft";
  const color =
    normalizedStatus === "published"
      ? "success"
      : normalizedStatus === "archived"
        ? "default"
        : "warning";
  return (
    <Chip
      label={`${normalizedStatus.charAt(0).toUpperCase()}${normalizedStatus.slice(1)}`}
      color={color}
      size="small"
      variant="outlined"
      sx={{ fontWeight: 700, letterSpacing: 0.2, minWidth: 92 }}
    />
  );
}

function ThemeSwatch({ theme, size = 28 }) {
  const bg = theme?.background || "#ffffff";
  const fg = theme?.color || "#111111";
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        flex: "0 0 auto",
        borderRadius: 1,
        border: "1px solid",
        borderColor: "divider",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: bg,
        color: fg,
        fontSize: 10,
        fontWeight: 700,
        letterSpacing: 0.2,
      }}
    >
      Aa
    </Box>
  );
}

/* ----------------------------- Thumbnail field ---------------------------- */

function ThumbnailField({ value, onChange, onBlur, error = "", disabled }) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [value]);

  const hasValue = Boolean((value || "").trim());
  const canPreview = hasValue && isValidHttpUrl(value.trim());

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
        Thumbnail *
      </Typography>
      <Typography variant="caption" color="text.secondary">
        Main image shown in listings. Paste an image URL.
      </Typography>

      <Box
        sx={{
          mt: 1,
          display: "grid",
          gap: 2,
          gridTemplateColumns: {
            xs: "1fr",
            sm: "minmax(0, 1fr) 220px",
          },
          alignItems: "start",
        }}
      >
        <Stack spacing={1}>
          <TextField
            label="Thumbnail Image URL"
            name="thumbnailUrl"
            type="url"
            autoComplete="off"
            value={value || ""}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
            fullWidth
            required
            error={Boolean(error)}
            helperText={error || undefined}
            placeholder="https://example.com/thumbnail.jpg"
            disabled={disabled}
          />
          {hasValue && (
            <Box>
              <Button
                size="small"
                color="error"
                startIcon={<DeleteOutlineOutlined />}
                onClick={() => onChange("")}
                disabled={disabled}
              >
                Remove thumbnail
              </Button>
            </Box>
          )}
        </Stack>

        {/* Preview */}
        <Box
          sx={{
            width: "100%",
            aspectRatio: "4 / 3",
            borderRadius: 2,
            border: "1px solid",
            borderColor: error ? "error.main" : "divider",
            bgcolor: "action.hover",
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {canPreview && !imgError ? (
            <Box
              component="img"
              src={value.trim()}
              alt="Thumbnail preview"
              onError={() => setImgError(true)}
              sx={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <Box sx={{ textAlign: "center", color: "text.disabled", p: 1 }}>
              <ImageOutlined fontSize="large" aria-hidden="true" />
              <Typography variant="caption" display="block">
                {canPreview && imgError ? "Could not load image" : "No preview"}
              </Typography>
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
}

/* ---------------------------- Photos uploader ----------------------------- */

function PhotoUploader({
  value = [],
  onChange,
  disabled = false,
  validationError = "",
}) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const photos = useMemo(() => parsePhotos(value), [value]);

  const handleFiles = useCallback(
    async (event) => {
      const files = Array.from(event.target.files || []);
      event.target.value = "";
      if (!files.length) return;

      const invalidFile = files.find((f) => !f.type.startsWith("image/"));
      if (invalidFile) {
        setError("Please select image files only.");
        return;
      }
      const oversizedFile = files.find((f) => f.size > 10 * 1024 * 1024);
      if (oversizedFile) {
        setError("Each image must be 10 MB or smaller.");
        return;
      }

      setError("");
      setUploading(true);

      try {
        const uploadedUrls = [];
        for (const file of files) {
          const body = new FormData();
          body.append("upload", file);
          const response = await axios.post(IMAGE_UPLOAD_URL, body, {
            headers: getHeaders(),
          });
          const data = response.data;
          const imageUrl =
            data?.url ||
            data?.data?.url ||
            data?.file?.url ||
            data?.data?.file?.url;

          if (
            typeof imageUrl !== "string" ||
            !/^https?:\/\/\S+$/i.test(imageUrl.trim())
          ) {
            throw new Error(
              `The upload response did not contain a valid URL for "${file.name}".`,
            );
          }
          uploadedUrls.push(imageUrl.trim());
        }

        onChange([...photos, ...uploadedUrls]);
      } catch (err) {
        console.error("Photo upload failed:", err);
        setError(
          err.response?.data?.message ||
            err.response?.data?.error ||
            err.message ||
            "Failed to upload photos.",
        );
      } finally {
        setUploading(false);
      }
    },
    [onChange, photos],
  );

  const removePhoto = (index) => {
    onChange(photos.filter((_, i) => i !== index));
  };

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
        Additional Photos *
      </Typography>
      <Typography variant="caption" color="text.secondary">
        Upload at least one gallery image. Each is saved to the template.
      </Typography>

      <input
        ref={inputRef}
        id="template-photo-upload"
        name="templatePhotos"
        hidden
        multiple
        type="file"
        accept="image/*"
        onChange={handleFiles}
        disabled={disabled || uploading}
      />

      <ButtonBase
        component="label"
        htmlFor="template-photo-upload"
        disabled={disabled || uploading}
        focusRipple
        sx={{
          mt: 1,
          border: "1.5px dashed",
          borderColor: validationError ? "error.main" : "divider",
          borderRadius: 2,
          p: 2.5,
          textAlign: "center",
          width: "100%",
          minHeight: 132,
          cursor: disabled || uploading ? "not-allowed" : "pointer",
          bgcolor: "grey.50",
          transition: "background-color 120ms ease, border-color 120ms ease",
          "&:hover": {
            bgcolor: disabled || uploading ? "grey.50" : "action.hover",
            borderColor: validationError
              ? "error.main"
              : disabled || uploading
                ? "divider"
                : "primary.main",
          },
          "&.Mui-focusVisible": {
            outline: "3px solid",
            outlineColor: "primary.light",
            outlineOffset: 2,
          },
        }}
      >
        <Box>
          <Box
            sx={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 44,
              height: 44,
              borderRadius: "50%",
              bgcolor: "background.paper",
              mb: 1,
              boxShadow: 1,
            }}
          >
            {uploading ? (
              <CircularProgress size={20} />
            ) : (
              <CloudUploadOutlined
                color={validationError ? "error" : "primary"}
                fontSize="small"
              />
            )}
          </Box>
          <Typography variant="body2" fontWeight={600}>
            {uploading ? "Uploading Photos…" : "Upload Photos"}
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block">
            PNG, JPG, WEBP · max 10 MB each
          </Typography>
        </Box>
      </ButtonBase>

      {validationError && (
        <FormHelperText error sx={{ mt: 1 }}>
          {validationError}
        </FormHelperText>
      )}

      {error && (
        <Alert severity="error" sx={{ mt: 1.5 }} aria-live="polite">
          {error}
        </Alert>
      )}

      {photos.length > 0 && (
        <Box
          sx={{
            mt: 2,
            display: "grid",
            gap: 1.25,
            gridTemplateColumns: {
              xs: "repeat(2, minmax(0, 1fr))",
              sm: "repeat(3, minmax(0, 1fr))",
              md: "repeat(4, minmax(0, 1fr))",
            },
          }}
        >
          {photos.map((photo, index) => (
            <Paper
              key={`${photo}-${index}`}
              variant="outlined"
              sx={{ overflow: "hidden", borderRadius: 2 }}
            >
              <Box
                component="img"
                src={photo}
                alt={`Template photo ${index + 1}`}
                sx={{
                  display: "block",
                  width: "100%",
                  height: 96,
                  objectFit: "cover",
                  bgcolor: "grey.100",
                }}
              />
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  pl: 1,
                  minHeight: 44,
                }}
              >
                <Typography variant="caption" color="text.secondary" noWrap>
                  Photo {index + 1}
                </Typography>
                <IconButton
                  color="error"
                  aria-label={`Remove photo ${index + 1}`}
                  onClick={() => removePhoto(index)}
                  disabled={disabled || uploading}
                  sx={{ minWidth: 44, minHeight: 44 }}
                >
                  <DeleteOutlineOutlined fontSize="small" />
                </IconButton>
              </Box>
            </Paper>
          ))}
        </Box>
      )}

      <FormHelperText aria-live="polite">
        {photos.length} photo{photos.length === 1 ? "" : "s"} selected
      </FormHelperText>
    </Box>
  );
}

/* ------------------------------- Main page -------------------------------- */

export default function ViewTemplate() {
  const [templates, setTemplates] = useState([]);
  const [categories, setCategories] = useState([]);
  const [themes, setThemes] = useState([]);
  const [allPages, setAllPages] = useState([]);
  const [loadedPagesCategoryId, setLoadedPagesCategoryId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [openingTemplateId, setOpeningTemplateId] = useState(null);

  /* Page-level messages (list loading, opening a template, success) */
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  /* Messages shown INSIDE the dialogs */
  const [dialogError, setDialogError] = useState("");
  const [deleteError, setDeleteError] = useState("");

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);

  /* Live validation result for the whole edit form */
  const errors = useMemo(() => validateForm(form), [form]);
  const errorList = useMemo(() => Object.values(errors), [errors]);

  const fieldError = (name) =>
    touched[name] || submitted ? errors[name] || "" : "";

  const markTouched = (...names) =>
    setTouched((previous) => {
      const next = { ...previous };
      let changed = false;
      for (const name of names) {
        if (!next[name]) {
          next[name] = true;
          changed = true;
        }
      }
      return changed ? next : previous;
    });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const headers = getHeaders();
      const [tplRes, catRes, themeRes] = await Promise.all([
        axios.get(`${TEMPLATES_URL}/admin/all`, { headers }),
        axios.get(CATEGORIES_URL, { headers }),
        axios.get(THEMES_URL, { headers }),
      ]);
      setTemplates(getArray(tplRes, ["templates"]));
      setCategories(getArray(catRes, ["categories"]));
      setThemes(getArray(themeRes, ["themes"]));
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load templates.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!editOpen || !form.categoryId) {
      return undefined;
    }

    const controller = new AbortController();
    const loadCategoryPages = async () => {
      try {
        const pages = [];
        let totalPages = 1;

        for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
          const response = await axios.get(PAGES_URL, {
            headers: getHeaders(),
            params: {
              categoryId: form.categoryId,
              page: pageNumber,
              limit: PAGES_PER_REQUEST,
            },
            signal: controller.signal,
          });
          pages.push(...getArray(response, ["pages"]));
          totalPages = Math.ceil(
            Number(response.data?.total) / PAGES_PER_REQUEST,
          );
        }

        if (!controller.signal.aborted) {
          setAllPages(pages);
          setLoadedPagesCategoryId(String(form.categoryId));
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setAllPages([]);
        setLoadedPagesCategoryId(String(form.categoryId));
        setDialogError(
          err.response?.data?.message ||
            err.message ||
            "Unable to load pages for the selected category.",
        );
      }
    };

    loadCategoryPages();
    return () => controller.abort();
  }, [editOpen, form.categoryId]);

  const updateField = (field, value) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  /* Props shared by plain TextFields in the edit form */
  const textProps = (name, hint) => {
    const message = fieldError(name);
    return {
      name,
      value: form[name],
      onChange: (e) => updateField(name, e.target.value),
      onBlur: () => markTouched(name),
      error: Boolean(message),
      helperText: message || hint || undefined,
      required: true,
      fullWidth: true,
      autoComplete: "off",
    };
  };

  const resetEditState = () => {
    setTouched({});
    setSubmitted(false);
    setDialogError("");
  };

  const openEdit = async (template) => {
    setError("");
    setNotice("");
    resetEditState();
    const id = getTemplateId(template);
    setOpeningTemplateId(id ?? null);
    try {
      if (id == null) throw new Error("Template ID was not found.");
      const response = await axios.get(`${TEMPLATES_URL}/admin/${id}`, {
        headers: getHeaders(),
      });
      const full = getPayload(response);

      setSelectedTemplate(full);
      setForm(templateToForm(full));
      setEditOpen(true);
    } catch (err) {
      if (getTemplateId(template) != null) {
        setSelectedTemplate(template);
        setForm(templateToForm(template));
        setEditOpen(true);
        setDialogError(
          "Full template details couldn't load — using list data. Review all fields before saving.",
        );
      } else {
        setError(
          err.response?.data?.message ||
            err.message ||
            "Unable to open template.",
        );
      }
    } finally {
      setOpeningTemplateId(null);
    }
  };

  const closeEdit = () => {
    if (saving) return;
    setEditOpen(false);
    setSelectedTemplate(null);
    setForm(EMPTY_FORM);
    resetEditState();
  };

  const handleCategoryChange = (event) => {
    const { value } = event.target;
    setForm((prev) => ({
      ...prev,
      categoryId: value,
      pages: {}, // pages belong to a category, so clear them on change
    }));
    setDialogError("");
    markTouched("categoryId", "pages");
  };

  const handleThemeChange = (event) => {
    const values = event.target.value;
    const themeIds = typeof values === "string" ? values.split(",") : values;
    setForm((prev) => {
      const stillValid =
        themeIds.length === 0
          ? ""
          : themeIds.includes(String(prev.defaultThemeId))
            ? prev.defaultThemeId
            : String(themeIds[0]);
      return { ...prev, themeIds, defaultThemeId: stillValid };
    });
    markTouched("themeIds", "defaultThemeId");
  };

  const togglePage = (pagesId) => {
    setForm((prev) => {
      const id = String(pagesId);
      const next = { ...prev.pages };
      if (next[id]) {
        delete next[id];
      } else {
        next[id] = {
          isDefault: Object.keys(prev.pages).length === 0 ? 1 : 0,
          sortOrder: Object.keys(prev.pages).length,
        };
      }
      return { ...prev, pages: next };
    });
    markTouched("pages");
  };

  const setPageDefault = (pagesId, isDefault) => {
    setForm((prev) => ({
      ...prev,
      pages: {
        ...prev.pages,
        [String(pagesId)]: {
          ...prev.pages[String(pagesId)],
          isDefault: isDefault ? 1 : 0,
        },
      },
    }));
    markTouched("pages");
  };

  const saveTemplate = async (event) => {
    event.preventDefault();
    setDialogError("");
    setError("");
    setNotice("");
    setSubmitted(true);

    const id = getTemplateId(selectedTemplate);
    if (id == null) {
      setDialogError("Template ID is missing. Close this dialog and retry.");
      return;
    }

    /* Field errors appear inline and in the summary at the top of the dialog */
    if (Object.keys(errors).length > 0) return;

    const payload = {
      name: form.name.trim(),
      categoryId: Number(form.categoryId),
      language: form.language.trim(),
      shortDescription: form.shortDescription.trim(),
      description: form.description.trim(),
      thumbnailUrl: form.thumbnailUrl.trim(),
      photos: parsePhotos(form.photos),
      price: Number(form.price),
      currency: form.currency.trim().toUpperCase(),
      validityDays: Number(form.validityDays),
      status: form.status,
      themeIds: form.themeIds.map(Number),
      defaultThemeId: Number(form.defaultThemeId),
      pages: Object.entries(form.pages).map(([pagesId, meta]) => ({
        pagesId: Number(pagesId),
        isDefault: meta.isDefault,
        sortOrder: meta.sortOrder ?? 0,
      })),
    };

    setSaving(true);
    try {
      await axios.put(`${TEMPLATES_URL}/${id}`, payload, {
        headers: { ...getHeaders(), "Content-Type": "application/json" },
      });
      setEditOpen(false);
      setSelectedTemplate(null);
      setForm(EMPTY_FORM);
      resetEditState();
      setNotice("Template updated successfully.");
      await loadData();
    } catch (err) {
      const data = err.response?.data;
      setDialogError(
        data?.message ||
          data?.error ||
          (Array.isArray(data?.errors) ? data.errors.join(", ") : "") ||
          err.message ||
          "Failed to update the template.",
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteTemplate = async () => {
    const id = getTemplateId(selectedTemplate);
    if (id == null) {
      setDeleteError("Cannot delete: template ID is missing.");
      return;
    }
    setSaving(true);
    setDeleteError("");
    setError("");
    setNotice("");
    try {
      await axios.delete(`${TEMPLATES_URL}/${id}`, { headers: getHeaders() });
      setDeleteOpen(false);
      setEditOpen(false);
      setSelectedTemplate(null);
      setNotice("Template deleted successfully.");
      await loadData();
    } catch (err) {
      setDeleteError(
        err.response?.data?.message ||
          err.message ||
          "Failed to delete the template.",
      );
    } finally {
      setSaving(false);
    }
  };

  const openDelete = (template) => {
    setSelectedTemplate(template);
    setDeleteOpen(true);
    setDeleteError("");
    setError("");
    setNotice("");
  };
  const closeDelete = () => {
    if (!saving) {
      setDeleteOpen(false);
      setDeleteError("");
    }
  };

  const selectedPageIds = new Set(Object.keys(form.pages));
  const pagesById = new Map(
    (selectedTemplate?.pages || []).map((page) => [String(getId(page)), page]),
  );
  allPages.forEach((page) => pagesById.set(String(getId(page)), page));
  const editPages = Array.from(pagesById.values())
    .filter(
      (page) =>
        selectedPageIds.has(String(getId(page))) ||
        String(getPageCategoryId(page)) === String(form.categoryId),
    )
    .sort((a, b) => {
      const idA = String(getId(a));
      const idB = String(getId(b));
      const sortA = form.pages[idA]?.sortOrder ?? 0;
      const sortB = form.pages[idB]?.sortOrder ?? 0;
      return sortA - sortB;
    });
  const pagesLoading =
    editOpen &&
    form.categoryId &&
    String(loadedPagesCategoryId) !== String(form.categoryId);

  const selectedThemeObjects = themes.filter((t) =>
    form.themeIds.map(String).includes(String(getId(t))),
  );

  const grid3 = {
    display: "grid",
    gap: 2,
    gridTemplateColumns: {
      xs: "1fr",
      sm: "repeat(2, minmax(0, 1fr))",
      md: "repeat(3, minmax(0, 1fr))",
    },
  };

  const showErrorSummary = submitted && errorList.length > 0;

  return (
    <Box sx={{ px: { xs: 2, sm: 3 }, py: 4, maxWidth: 1400, mx: "auto" }}>
      {/* Header */}
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          alignItems: { xs: "stretch", sm: "center" },
          justifyContent: "space-between",
          gap: 2,
          mb: 3,
        }}
      >
        <Box>
          <Typography
            variant="overline"
            sx={{ letterSpacing: 1.2, color: "text.secondary" }}
          >
            Admin · Templates
          </Typography>
          <Typography
            component="h1"
            variant="h4"
            fontWeight={700}
            sx={{ lineHeight: 1.2, textWrap: "balance" }}
          >
            Template Management
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            Review, edit, and manage website templates.
          </Typography>
        </Box>

        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={1}
          sx={{ flexShrink: 0 }}
        >
          <Button
            variant="outlined"
            startIcon={
              loading ? <CircularProgress size={18} /> : <RefreshIcon />
            }
            onClick={loadData}
            disabled={loading}
            sx={{ minHeight: 44 }}
          >
            {loading ? "Refreshing…" : "Refresh Templates"}
          </Button>
          <Button
            component={Link}
            to="/admin/templates"
            variant="contained"
            startIcon={<AddIcon />}
            sx={{ minHeight: 44 }}
          >
            Add Template
          </Button>
        </Stack>
      </Box>

      {(error || notice) && (
        <Box
          sx={{ display: "flex", flexDirection: "column", gap: 1, mb: 2 }}
          aria-live="polite"
        >
          {error && (
            <Alert severity="error" onClose={() => setError("")}>
              {error}
            </Alert>
          )}
          {notice && (
            <Alert severity="success" onClose={() => setNotice("")}>
              {notice}
            </Alert>
          )}
        </Box>
      )}

      {/* Table card */}
      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: "hidden" }}>
        {loading ? (
          <Box
            sx={{
              py: 10,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 2,
            }}
          >
            <CircularProgress aria-label="Loading templates" />
            <Typography color="text.secondary" role="status">
              Loading Templates…
            </Typography>
          </Box>
        ) : templates.length === 0 ? (
          <Box sx={{ py: 8, px: 3, textAlign: "center" }}>
            <Box
              sx={{
                width: 56,
                height: 56,
                borderRadius: "50%",
                bgcolor: "action.hover",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                mb: 1,
              }}
            >
              <ImageOutlined color="disabled" />
            </Box>
            <Typography component="h2" variant="h6" fontWeight={700}>
              No Templates Found
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
              Create a template using the Add Template page.
            </Typography>
            <Button
              component={Link}
              to="/admin/templates"
              variant="contained"
              startIcon={<AddIcon />}
              sx={{ minHeight: 44 }}
            >
              Add Template
            </Button>
          </Box>
        ) : (
          <>
            <Box
              sx={{
                display: { xs: "grid", md: "none" },
                gap: 1.5,
                p: 1.5,
              }}
            >
              {templates.map((template) => {
                const id = getTemplateId(template);
                const categoryId = getCategoryId(template);
                const category = categories.find(
                  (item) =>
                    String(item.categoryId ?? item.id) === String(categoryId),
                );
                const isOpening = String(openingTemplateId) === String(id);

                return (
                  <Paper
                    key={id ?? template.name}
                    variant="outlined"
                    sx={{ p: 2 }}
                  >
                    <Stack spacing={1.5}>
                      <Box sx={{ display: "flex", gap: 1.5, minWidth: 0 }}>
                        {template.thumbnailUrl ? (
                          <Box
                            component="img"
                            src={template.thumbnailUrl}
                            alt=""
                            loading="lazy"
                            width={80}
                            height={60}
                            sx={{
                              width: 80,
                              height: 60,
                              objectFit: "cover",
                              borderRadius: 1,
                              flex: "0 0 auto",
                              bgcolor: "action.hover",
                            }}
                          />
                        ) : (
                          <Box
                            aria-hidden="true"
                            sx={{
                              width: 80,
                              height: 60,
                              borderRadius: 1,
                              bgcolor: "action.hover",
                              display: "grid",
                              placeItems: "center",
                              flex: "0 0 auto",
                            }}
                          >
                            <ImageOutlined sx={{ color: "text.disabled" }} />
                          </Box>
                        )}
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Typography
                            fontWeight={700}
                            sx={{ overflowWrap: "anywhere" }}
                          >
                            {template.name || "Untitled Template"}
                          </Typography>
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{ overflowWrap: "anywhere" }}
                          >
                            {category?.name ||
                              template.categoryName ||
                              "Uncategorized"}
                          </Typography>
                        </Box>
                      </Box>

                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 1,
                          flexWrap: "wrap",
                        }}
                      >
                        <Typography
                          fontWeight={700}
                          sx={{ fontVariantNumeric: "tabular-nums" }}
                        >
                          {formatMoney(template.price, template.currency)}
                        </Typography>
                        <StatusChip status={template.status} />
                      </Box>

                      <Stack direction="row" spacing={1}>
                        <Button
                          fullWidth
                          variant="outlined"
                          startIcon={
                            isOpening ? (
                              <CircularProgress size={18} />
                            ) : (
                              <EditIcon />
                            )
                          }
                          onClick={() => openEdit(template)}
                          disabled={openingTemplateId !== null || saving}
                          sx={{ minHeight: 44 }}
                        >
                          {isOpening ? "Opening…" : "Edit"}
                        </Button>
                        <Button
                          fullWidth
                          variant="outlined"
                          color="error"
                          startIcon={<DeleteIcon />}
                          onClick={() => openDelete(template)}
                          disabled={openingTemplateId !== null || saving}
                          sx={{ minHeight: 44 }}
                        >
                          Delete
                        </Button>
                      </Stack>
                    </Stack>
                  </Paper>
                );
              })}
            </Box>

            <TableContainer
              sx={{ maxHeight: 640, display: { xs: "none", md: "block" } }}
            >
              <Table stickyHeader size="medium" aria-label="Templates">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ width: "50%" }}>Template</TableCell>
                    <TableCell sx={{ width: "18%" }} align="right">
                      Price
                    </TableCell>
                    <TableCell sx={{ width: "16%" }}>Status</TableCell>
                    <TableCell sx={{ width: "16%" }} align="right">
                      Actions
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {templates.map((template) => {
                    const id = getTemplateId(template);
                    const categoryId = getCategoryId(template);
                    const category = categories.find(
                      (item) =>
                        String(item.categoryId ?? item.id) ===
                        String(categoryId),
                    );
                    return (
                      <TableRow key={id ?? template.name} hover>
                        <TableCell>
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 1.5,
                              minWidth: 0,
                            }}
                          >
                            {template.thumbnailUrl ? (
                              <Box
                                component="img"
                                src={template.thumbnailUrl}
                                alt=""
                                loading="lazy"
                                width={64}
                                height={48}
                                sx={{
                                  width: 64,
                                  height: 48,
                                  objectFit: "cover",
                                  borderRadius: 1,
                                  flex: "0 0 auto",
                                  bgcolor: "action.hover",
                                }}
                              />
                            ) : (
                              <Box
                                aria-hidden="true"
                                sx={{
                                  width: 64,
                                  height: 48,
                                  borderRadius: 1,
                                  bgcolor: "action.hover",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flex: "0 0 auto",
                                }}
                              >
                                <ImageOutlined
                                  fontSize="small"
                                  sx={{ color: "text.disabled" }}
                                />
                              </Box>
                            )}
                            <Box sx={{ minWidth: 0 }}>
                              <Typography
                                fontWeight={600}
                                noWrap
                                title={template.name || "Untitled Template"}
                              >
                                {template.name || "Untitled Template"}
                              </Typography>
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                noWrap
                                component="div"
                              >
                                {category?.name ||
                                  template.categoryName ||
                                  "Uncategorized"}
                              </Typography>
                            </Box>
                          </Box>
                        </TableCell>
                        <TableCell align="right">
                          <Typography
                            fontWeight={600}
                            sx={{ fontVariantNumeric: "tabular-nums" }}
                          >
                            {formatMoney(template.price, template.currency)}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <StatusChip status={template.status} />
                        </TableCell>
                        <TableCell align="right">
                          <Box
                            sx={{
                              display: "flex",
                              gap: 0.5,
                              justifyContent: "flex-end",
                              flexWrap: "wrap",
                            }}
                          >
                            <Tooltip title="Edit Template">
                              <span>
                                <IconButton
                                  color="primary"
                                  onClick={() => openEdit(template)}
                                  disabled={
                                    openingTemplateId !== null || saving
                                  }
                                  aria-label={`Edit ${template.name || "template"}`}
                                  sx={{ minWidth: 44, minHeight: 44 }}
                                >
                                  {String(openingTemplateId) === String(id) ? (
                                    <CircularProgress size={20} />
                                  ) : (
                                    <EditIcon fontSize="small" />
                                  )}
                                </IconButton>
                              </span>
                            </Tooltip>
                            <Tooltip title="Delete Template">
                              <span>
                                <IconButton
                                  color="error"
                                  onClick={() => openDelete(template)}
                                  disabled={
                                    openingTemplateId !== null || saving
                                  }
                                  aria-label={`Delete ${template.name || "template"}`}
                                  sx={{ minWidth: 44, minHeight: 44 }}
                                >
                                  <DeleteIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                          </Box>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}
      </Paper>

      {/* ----------------------------- Edit dialog ---------------------------- */}
      <Dialog
        open={editOpen}
        onClose={closeEdit}
        fullWidth
        maxWidth="md"
        scroll="paper"
        slotProps={{
          paper: {
            sx: {
              m: { xs: 1, sm: 4 },
              maxHeight: { xs: "calc(100% - 16px)", sm: "calc(100% - 64px)" },
            },
          },
        }}
      >
        <Box
          component="form"
          onSubmit={saveTemplate}
          noValidate
          sx={{
            display: "flex",
            flexDirection: "column",
            flex: "1 1 auto",
            minHeight: 0,
            overflow: "hidden",
          }}
        >
          <DialogTitle sx={{ pr: 7 }}>
            Edit Template
            <IconButton
              onClick={closeEdit}
              disabled={saving}
              sx={{
                position: "absolute",
                right: 8,
                top: 8,
                minWidth: 44,
                minHeight: 44,
              }}
              aria-label="Close Edit Template"
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </DialogTitle>

          {/* Errors pinned inside the dialog, outside the scrolling area */}
          {(dialogError || showErrorSummary) && (
            <Box
              sx={{
                px: { xs: 2, sm: 3 },
                pb: 1.5,
                display: "flex",
                flexDirection: "column",
                gap: 1,
              }}
              aria-live="polite"
            >
              {dialogError && (
                <Alert
                  severity="error"
                  role="alert"
                  onClose={() => setDialogError("")}
                >
                  {dialogError}
                </Alert>
              )}
              {showErrorSummary && (
                <Alert severity="error" role="alert">
                  <Typography variant="body2" fontWeight={700}>
                    Please fix the following before saving:
                  </Typography>
                  <Box
                    component="ul"
                    sx={{
                      m: 0,
                      mt: 0.5,
                      pl: 2.5,
                      maxHeight: 120,
                      overflowY: "auto",
                    }}
                  >
                    {errorList.map((message) => (
                      <li key={message}>
                        <Typography variant="body2">{message}</Typography>
                      </li>
                    ))}
                  </Box>
                </Alert>
              )}
            </Box>
          )}

          <DialogContent dividers>
            <Stack spacing={3} sx={{ pt: 1 }}>
              {/* Basics */}
              <Box>
                <SectionTitle hint="Core details of the template. All fields are required.">
                  Basics
                </SectionTitle>
                <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <TextField
                    {...textProps("name")}
                    label="Template Name"
                    inputProps={{ maxLength: LIMITS.name.max }}
                  />
                  <FormControl
                    fullWidth
                    required
                    error={Boolean(fieldError("categoryId"))}
                  >
                    <InputLabel id="edit-category-label">Category</InputLabel>
                    <Select
                      labelId="edit-category-label"
                      label="Category"
                      name="categoryId"
                      value={form.categoryId ?? ""}
                      onChange={handleCategoryChange}
                      onBlur={() => markTouched("categoryId")}
                    >
                      {categories.map((c) => {
                        const id = c.categoryId ?? c.id;
                        return (
                          <MenuItem key={id} value={String(id)}>
                            {c.name || c.title || `Category ${id}`}
                          </MenuItem>
                        );
                      })}
                    </Select>
                    {fieldError("categoryId") && (
                      <FormHelperText>
                        {fieldError("categoryId")}
                      </FormHelperText>
                    )}
                  </FormControl>
                  <TextField
                    {...textProps("language", "e.g. English, Hindi")}
                    label="Language"
                    inputProps={{ maxLength: LIMITS.language.max }}
                  />
                  <TextField
                    {...textProps(
                      "shortDescription",
                      `${form.shortDescription.trim().length}/${LIMITS.shortDescription.max} characters`,
                    )}
                    label="Short Description"
                    multiline
                    minRows={2}
                    inputProps={{ maxLength: LIMITS.shortDescription.max }}
                  />
                  <TextField
                    {...textProps(
                      "description",
                      `${form.description.trim().length}/${LIMITS.description.max} characters`,
                    )}
                    label="Description"
                    multiline
                    minRows={4}
                    inputProps={{ maxLength: LIMITS.description.max }}
                  />
                </Box>
              </Box>

              <Divider />

              {/* Media — thumbnail preview + additional photos */}
              <Box>
                <SectionTitle hint="Thumbnail preview and gallery images.">
                  Media
                </SectionTitle>
                <Stack spacing={3}>
                  <ThumbnailField
                    value={form.thumbnailUrl}
                    onChange={(val) => {
                      updateField("thumbnailUrl", val);
                      markTouched("thumbnailUrl");
                    }}
                    onBlur={() => markTouched("thumbnailUrl")}
                    error={fieldError("thumbnailUrl")}
                    disabled={saving}
                  />
                  <PhotoUploader
                    value={form.photos}
                    onChange={(photos) => {
                      updateField("photos", photos);
                      markTouched("photos");
                    }}
                    disabled={saving}
                    validationError={fieldError("photos")}
                  />
                </Stack>
              </Box>

              <Divider />

              {/* Pricing */}
              <Box>
                <SectionTitle hint="Price, currency, and validity window.">
                  Pricing
                </SectionTitle>
                <Box sx={grid3}>
                  <TextField
                    {...textProps("price")}
                    label="Price"
                    type="number"
                    inputMode="decimal"
                    inputProps={{ min: 0, step: "0.01" }}
                  />
                  <TextField
                    label="Currency"
                    name="currency"
                    value="INR"
                    required
                    fullWidth
                    disabled
                    // helperText="Currency is fixed to INR."
                  />
                  <TextField
                    {...textProps(
                      "validityDays",
                      `Between ${LIMITS.validityDays.min} and ${LIMITS.validityDays.max} days`,
                    )}
                    label="Validity (Days)"
                    type="number"
                    inputMode="numeric"
                    inputProps={{
                      min: LIMITS.validityDays.min,
                      max: LIMITS.validityDays.max,
                      step: 1,
                    }}
                  />
                </Box>
              </Box>

              <Divider />

              {/* Themes */}
              <Box>
                <SectionTitle hint="Pick at least one theme and set exactly one as the default.">
                  Themes
                </SectionTitle>

                <FormControl
                  fullWidth
                  required
                  error={Boolean(fieldError("themeIds"))}
                >
                  <InputLabel id="edit-themes-label">Themes</InputLabel>
                  <Select
                    labelId="edit-themes-label"
                    name="themeIds"
                    multiple
                    value={form.themeIds}
                    label="Themes"
                    onChange={handleThemeChange}
                    onBlur={() => markTouched("themeIds")}
                    renderValue={() => (
                      <Box
                        sx={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: 0.75,
                          alignItems: "center",
                        }}
                      >
                        {selectedThemeObjects.length === 0 ? (
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{ py: 0.25 }}
                          >
                            Select themes…
                          </Typography>
                        ) : (
                          selectedThemeObjects.map((t) => {
                            const id = String(getId(t));
                            const isDefault =
                              String(form.defaultThemeId) === id;
                            return (
                              <Box
                                key={id}
                                sx={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 0.75,
                                  px: 0.75,
                                  py: 0.25,
                                  borderRadius: 1,
                                  border: "1px solid",
                                  borderColor: isDefault
                                    ? "primary.main"
                                    : "divider",
                                  bgcolor: "background.paper",
                                  maxWidth: "100%",
                                }}
                              >
                                <ThemeSwatch theme={t} size={20} />
                                <Typography
                                  variant="caption"
                                  sx={{
                                    fontWeight: isDefault ? 700 : 500,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                    maxWidth: 140,
                                  }}
                                >
                                  {t.name || `Theme ${id}`}
                                </Typography>
                                {isDefault && (
                                  <Chip
                                    size="small"
                                    label="Default"
                                    color="primary"
                                    sx={{ height: 18, fontSize: 10 }}
                                  />
                                )}
                              </Box>
                            );
                          })
                        )}
                      </Box>
                    )}
                  >
                    {themes.map((theme) => {
                      const id = String(getId(theme));
                      const checked = form.themeIds.map(String).includes(id);
                      const isDefault =
                        String(form.defaultThemeId) === id && checked;
                      return (
                        <MenuItem
                          key={id}
                          value={id}
                          sx={{ gap: 1.25, minHeight: 52 }}
                        >
                          <Checkbox
                            size="small"
                            checked={checked}
                            tabIndex={-1}
                            disableRipple
                            sx={{ p: 0.25, mr: 0.25 }}
                          />
                          <ThemeSwatch theme={theme} size={32} />
                          <Box sx={{ minWidth: 0, flex: "1 1 auto" }}>
                            <Typography variant="body2" fontWeight={600} noWrap>
                              {theme.name || `Theme ${id}`}
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              noWrap
                              component="div"
                            >
                              {theme.background || "#ffffff"} ·{" "}
                              {theme.color || "#111111"}
                            </Typography>
                          </Box>
                          {isDefault && (
                            <Chip
                              size="small"
                              label="Default"
                              color="primary"
                              sx={{ height: 20, fontSize: 11 }}
                            />
                          )}
                        </MenuItem>
                      );
                    })}
                    {themes.length === 0 && (
                      <MenuItem disabled value="">
                        No themes available
                      </MenuItem>
                    )}
                  </Select>
                  {fieldError("themeIds") && (
                    <FormHelperText>{fieldError("themeIds")}</FormHelperText>
                  )}
                </FormControl>

                {selectedThemeObjects.length > 0 && (
                  <Box sx={{ mt: 2 }}>
                    <Typography
                      component="h4"
                      variant="subtitle2"
                      sx={{ mb: 1 }}
                    >
                      Default Theme *
                    </Typography>
                    <Box
                      sx={{
                        display: "grid",
                        gap: 1.25,
                        gridTemplateColumns: {
                          xs: "1fr",
                          sm: "repeat(2, minmax(0, 1fr))",
                          md: "repeat(3, minmax(0, 1fr))",
                        },
                      }}
                    >
                      {selectedThemeObjects.map((theme) => {
                        const id = String(getId(theme));
                        const active = String(form.defaultThemeId) === id;
                        return (
                          <ButtonBase
                            key={id}
                            aria-pressed={active}
                            aria-label={`Set ${theme.name || `Theme ${id}`} as the default theme`}
                            onClick={() => {
                              updateField("defaultThemeId", id);
                              markTouched("defaultThemeId");
                            }}
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 1.25,
                              p: 1.25,
                              borderRadius: 2,
                              border: "2px solid",
                              borderColor: active
                                ? "primary.main"
                                : fieldError("defaultThemeId")
                                  ? "error.main"
                                  : "divider",
                              bgcolor: active
                                ? "action.selected"
                                : "background.paper",
                              cursor: "pointer",
                              transition:
                                "border-color 120ms ease, background-color 120ms ease",
                              "&:hover": {
                                borderColor: active
                                  ? "primary.main"
                                  : "text.disabled",
                                bgcolor: active
                                  ? "action.selected"
                                  : "action.hover",
                              },
                              width: "100%",
                              minHeight: 64,
                              textAlign: "left",
                              "&.Mui-focusVisible": {
                                outline: "2px solid",
                                outlineColor: "primary.main",
                                outlineOffset: 2,
                              },
                            }}
                          >
                            <ThemeSwatch theme={theme} size={40} />
                            <Box sx={{ minWidth: 0, flex: "1 1 auto" }}>
                              <Typography
                                variant="body2"
                                fontWeight={600}
                                noWrap
                              >
                                {theme.name || `Theme ${id}`}
                              </Typography>
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                noWrap
                                component="div"
                              >
                                {active ? "Selected as default" : "Set default"}
                              </Typography>
                            </Box>
                            {active && (
                              <Chip
                                size="small"
                                label="Default"
                                color="primary"
                                sx={{ height: 22, fontSize: 11 }}
                              />
                            )}
                          </ButtonBase>
                        );
                      })}
                    </Box>
                    {fieldError("defaultThemeId") && (
                      <FormHelperText error sx={{ mt: 1 }}>
                        {fieldError("defaultThemeId")}
                      </FormHelperText>
                    )}
                  </Box>
                )}
              </Box>

              <Divider />

              {/* Pages */}
              <Box>
                <SectionTitle hint="Choose at least one page that belongs to this template.">
                  Pages *
                </SectionTitle>
                <Paper
                  variant="outlined"
                  sx={{
                    borderRadius: 2,
                    overflow: "hidden",
                    borderColor: fieldError("pages") ? "error.main" : "divider",
                  }}
                >
                  <TableContainer sx={{ overflowX: "auto" }}>
                    <Table
                      size="small"
                      aria-label="Template Pages"
                      sx={{ minWidth: 560 }}
                    >
                      <TableHead>
                        <TableRow>
                          <TableCell padding="checkbox" sx={{ width: 64 }}>
                            Include
                          </TableCell>
                          <TableCell>Page</TableCell>
                          <TableCell align="right" sx={{ width: 140 }}>
                            Base price
                          </TableCell>
                          <TableCell align="center" sx={{ width: 100 }}>
                            Default
                          </TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {editPages.map((page) => {
                          const id = String(getId(page));
                          const selected = Boolean(form.pages[id]);
                          const isDefault = form.pages[id]?.isDefault === 1;
                          const price = Number(
                            page.pagePrice ?? page.price ?? 0,
                          );
                          return (
                            <TableRow key={id} hover>
                              <TableCell padding="checkbox">
                                <Checkbox
                                  checked={selected}
                                  onChange={() => togglePage(id)}
                                  inputProps={{
                                    "aria-label": `${selected ? "Remove" : "Include"} ${page.title || page.name || "untitled page"}`,
                                  }}
                                />
                              </TableCell>
                              <TableCell>
                                <Typography variant="body2" noWrap>
                                  {page.title || page.name || "Untitled page"}
                                </Typography>
                              </TableCell>
                              <TableCell align="right">
                                <Typography
                                  variant="body2"
                                  sx={{ fontVariantNumeric: "tabular-nums" }}
                                >
                                  {price > 0
                                    ? formatMoney(price, form.currency)
                                    : "Free"}
                                </Typography>
                              </TableCell>
                              <TableCell align="center">
                                <Switch
                                  checked={isDefault}
                                  disabled={!selected}
                                  onChange={(e) =>
                                    setPageDefault(id, e.target.checked)
                                  }
                                  inputProps={{
                                    "aria-label": `Use ${page.title || page.name || "untitled page"} as a default page`,
                                  }}
                                />
                              </TableCell>
                            </TableRow>
                          );
                        })}
                        {editPages.length === 0 && (
                          <TableRow>
                            <TableCell colSpan={4} align="center">
                              <Box sx={{ py: 3 }}>
                                <Typography color="text.secondary">
                                  {!form.categoryId
                                    ? "Select a category to see its pages."
                                    : pagesLoading
                                      ? "Loading pages…"
                                      : "No pages available for this category."}
                                </Typography>
                              </Box>
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Paper>
                {fieldError("pages") && (
                  <FormHelperText error sx={{ mt: 1 }}>
                    {fieldError("pages")}
                  </FormHelperText>
                )}
              </Box>

              <Divider />

              {/* Status */}
              <Box>
                <SectionTitle hint="Control whether this template is live.">
                  Status
                </SectionTitle>
                <Box sx={{ maxWidth: 320 }}>
                  <FormControl
                    fullWidth
                    required
                    error={Boolean(fieldError("status"))}
                  >
                    <InputLabel id="edit-status-label">Status</InputLabel>
                    <Select
                      labelId="edit-status-label"
                      label="Status"
                      name="status"
                      value={form.status}
                      onChange={(e) => {
                        updateField("status", e.target.value);
                        markTouched("status", "pages");
                      }}
                      onBlur={() => markTouched("status")}
                    >
                      <MenuItem value="draft">Draft</MenuItem>
                      <MenuItem value="published">Published</MenuItem>
                      <MenuItem value="archived">Archived</MenuItem>
                    </Select>
                    {fieldError("status") && (
                      <FormHelperText>{fieldError("status")}</FormHelperText>
                    )}
                  </FormControl>
                </Box>
              </Box>
            </Stack>
          </DialogContent>
          <DialogActions
            sx={{
              px: { xs: 2, sm: 3 },
              py: 2,
              flexDirection: { xs: "column-reverse", sm: "row" },
              "& > :not(style)": { m: { xs: 0, sm: undefined } },
            }}
          >
            <Button
              onClick={closeEdit}
              disabled={saving}
              sx={{ minHeight: 44, width: { xs: "100%", sm: "auto" } }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={saving || Boolean(pagesLoading)}
              sx={{ minHeight: 44, width: { xs: "100%", sm: "auto" } }}
              startIcon={
                saving ? (
                  <CircularProgress size={18} color="inherit" />
                ) : (
                  <EditIcon />
                )
              }
            >
              {saving ? "Saving…" : "Save Changes"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* ---------------------------- Delete dialog --------------------------- */}
      <Dialog
        open={deleteOpen}
        onClose={closeDelete}
        maxWidth="xs"
        fullWidth
        aria-describedby="delete-template-description"
        slotProps={{ paper: { sx: { m: { xs: 2, sm: 4 } } } }}
      >
        <DialogTitle sx={{ pr: 7 }}>
          Delete Template?
          <IconButton
            onClick={closeDelete}
            disabled={saving}
            sx={{
              position: "absolute",
              right: 8,
              top: 8,
              minWidth: 44,
              minHeight: 44,
            }}
            aria-label="Close Delete Template Dialog"
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {deleteError && (
            <Alert
              severity="error"
              role="alert"
              sx={{ mb: 2 }}
              onClose={() => setDeleteError("")}
            >
              {deleteError}
            </Alert>
          )}
          <Typography
            id="delete-template-description"
            sx={{ overflowWrap: "anywhere" }}
          >
            Delete <strong>{selectedTemplate?.name || "this template"}</strong>?
            This permanently removes the template and cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions
          sx={{
            px: { xs: 2, sm: 3 },
            py: 2,
            flexDirection: { xs: "column-reverse", sm: "row" },
            "& > :not(style)": { m: { xs: 0, sm: undefined } },
          }}
        >
          <Button
            onClick={closeDelete}
            disabled={saving}
            sx={{ minHeight: 44, width: { xs: "100%", sm: "auto" } }}
          >
            Cancel
          </Button>
          <Button
            color="error"
            variant="contained"
            onClick={deleteTemplate}
            disabled={saving}
            sx={{ minHeight: 44, width: { xs: "100%", sm: "auto" } }}
            startIcon={
              saving ? (
                <CircularProgress size={18} color="inherit" />
              ) : (
                <DeleteIcon />
              )
            }
          >
            {saving ? "Deleting…" : "Delete Template"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
