/* ------------------------------------------------------------------ */
/*  Escaping helpers                                                   */
/* ------------------------------------------------------------------ */
const escapeAttr = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );

const escapeHtml = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );

/**
 * Humanise a column key: "imageUrl" -> "Image Url", "price" -> "Price".
 */
export const humanize = (key) =>
  String(key)
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (c) => c.toUpperCase());

/**
 * Guess a sensible format from the key / sample value.
 */
export const guessFormat = (key, sample) => {
  const k = key.toLowerCase();
  if (/(price|amount|cost|salary|fee|total|subtotal|rate)$/.test(k))
    return "currency";
  if (/(date|created|updated|published|expires)(at|on)?$/.test(k))
    return "date";
  if (/(time|start|end)$/.test(k) && typeof sample === "string") return "time";
  if (/(qty|quantity|count|stock|number|age|rating|seats|rooms)/.test(k))
    return "number";
  return "";
};

/**
 * Decide whether a field should be rendered as text, image, or link.
 */
export const guessRenderer = (key) => {
  const k = key.toLowerCase();
  if (/(image|photo|thumbnail|avatar|logo|banner|cover)/.test(k))
    return "image";
  if (/^(url|link|website|href)$/.test(k) || /(Url|Link)$/.test(key))
    return "link";
  return "text";
};

/**
 * Build hydration markup for a resource table.
 *
 * @param {object}   opts
 * @param {string}   opts.resource   - key in siteData, e.g. "products"
 * @param {Array}    opts.columns    - [{ key, label, type, format, currency }]
 * @param {string}   [opts.title]    - optional <h2> above the table
 * @param {string}   [opts.emptyText]
 * @returns {string} HTML string ready to be inserted into CKEditor
 */
export function buildDataTableMarkup({
  resource,
  columns,
  title = "",
  emptyText = "No records added yet.",
}) {
  if (!resource || !columns?.length) return "";

  const headerCells = columns
    .map(
      (c) =>
        `<th style="text-align:left;padding:10px 12px;">${escapeHtml(
          c.label || humanize(c.key),
        )}</th>`,
    )
    .join("");

  const bodyCells = columns
    .map((c) => {
      const attrs = [`data-field="${escapeAttr(c.key)}"`];
      if (c.type === "image") {
        attrs.push(`data-attr="src"`);
        attrs.push(`data-fallback="/uploads/placeholder.png"`);
        return `<td style="padding:10px 12px;">
          <img ${attrs.join(
            " ",
          )} alt="" style="width:80px;height:60px;object-fit:cover;border-radius:6px;display:block;" />
        </td>`;
      }
      if (c.type === "link") {
        attrs.push(`data-attr="href"`);
        attrs.push(`data-prefix=""`);
        return `<td style="padding:10px 12px;">
          <a ${attrs.join(
            " ",
          )} target="_blank" rel="noopener" style="color:#0284c7;">&nbsp;</a>
        </td>`;
      }
      if (c.format) attrs.push(`data-format="${escapeAttr(c.format)}"`);
      if (c.format === "currency")
        attrs.push(`data-currency="${escapeAttr(c.currency || "INR")}"`);
      return `<td ${attrs.join(
        " ",
      )} style="padding:10px 12px;vertical-align:top;"></td>`;
    })
    .join("");

  const titleHtml = title
    ? `<h2 style="margin:0 0 12px;font-size:1.4rem;">${escapeHtml(title)}</h2>`
    : "";

  return `
<div data-entity="${escapeAttr(resource)}" data-empty-text="${escapeAttr(
    emptyText,
  )}" style="margin:24px 0;">
  ${titleHtml}
  <table style="width:100%;border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
    <thead style="background:#f8fafc;">
      <tr>${headerCells}</tr>
    </thead>
    <tbody>
      <tr data-row>${bodyCells}</tr>
    </tbody>
  </table>
</div>
`.trim();
}

/**
 * Return an array of { key, label, type, format, sample } for a resource's
 * first record, so the dialog can build column choices automatically.
 *
 * Excludes `id`, `*Id` (foreign keys), credentials, and audit fields.
 * Foreign-key labels are resolved at hydration time via
 * HYDRATION_RELATIONSHIPS, not here.
 */
export function inferColumns(records) {
  if (!Array.isArray(records) || !records.length) return [];
  const first = records[0];
  return Object.keys(first)
    .filter(
      (k) =>
        !/^id$/i.test(k) &&
        !/Id$/.test(k) &&
        !/(password|token)/i.test(k) &&
        !/^(createdAt|updatedAt)$/.test(k),
    )
    .map((key) => {
      const sample = first[key];
      return {
        key,
        label: humanize(key),
        type: guessRenderer(key),
        format: guessFormat(key, sample),
        sample,
      };
    });
}

export function buildFormMarkup({
  resource,
  fields = [],
  submitText = "Submit",
  successMessage = "Thank you. Your submission was received.",
}) {
  if (!resource || !Array.isArray(fields) || !fields.length) return "";
  const fieldMarkup = fields
    .map((field) => {
      const name = String(field.name || "").trim();
      if (!/^[a-z][a-z0-9_]*$/i.test(name)) return "";
      const label = escapeHtml(field.label || humanize(name));
      const required = field.required ? " required" : "";
      const type =
        field.type === "email"
          ? "email"
          : field.type === "phone"
            ? "tel"
            : field.type === "number"
              ? "number"
              : field.type === "date"
                ? "date"
                : field.type === "time"
                  ? "time"
                  : "text";

      if (field.type === "textarea") {
        return `<div style="margin-bottom:12px;"><label style="display:block;margin-bottom:6px;">${label}</label><textarea name="${escapeAttr(name)}"${required} rows="4" style="width:100%;"></textarea></div>`;
      }
      if (
        field.type === "select" &&
        Array.isArray(field.options) &&
        field.options.length
      ) {
        const options = field.options
          .map(
            (option) =>
              `<option value="${escapeAttr(option)}">${escapeHtml(humanize(option))}</option>`,
          )
          .join("");
        return `<div style="margin-bottom:12px;"><label style="display:block;margin-bottom:6px;">${label}</label><select name="${escapeAttr(name)}"${required} style="width:100%;"><option value="">Select</option>${options}</select></div>`;
      }
      if (field.type === "checkbox") {
        return `<div style="margin-bottom:12px;"><label><input type="checkbox" name="${escapeAttr(name)}" value="1"${required} /> ${label}</label></div>`;
      }
      return `<div style="margin-bottom:12px;"><label style="display:block;margin-bottom:6px;">${label}</label><input type="${type}" name="${escapeAttr(name)}"${required} style="width:100%;" /></div>`;
    })
    .join("");

  return `<form data-form="${escapeAttr(resource)}" data-success-message="${escapeAttr(successMessage)}" style="max-width:640px;margin:24px auto;padding:20px;border:1px solid #e5e7eb;border-radius:12px;">${fieldMarkup}<div style="position:absolute;left:-9999px;" aria-hidden="true"><label>Website</label><input type="text" name="website" tabindex="-1" autocomplete="off" /></div><button type="submit">${escapeHtml(submitText)}</button><p data-form-status role="status"></p></form>`;
}

/* ------------------------------------------------------------------ */
/*  Hydration logic (shared with Site.jsx)                             */
/* ------------------------------------------------------------------ */

/* Relationship lookups
 * --------------------
 * Tables store foreign keys (classId, teacherId, ...). At render time every
 * foreign key listed below is looked up in the related table and copied into
 * readable fields on the record, so a template can use
 *     <td data-field="teacherName"></td>
 * instead of showing the number in teacherId.
 *
 *   rel(entity, field, source, fallback)
 *       copy ONE value: related[source] -> record[field]
 *       (source is a column name, or a function(relatedRecord))
 *   via(entity, { field: source, ... })
 *       copy SEVERAL values from the same related record.
 *
 * Related records are enriched once before copying, so a source can itself
 * be a name the related record got from its own lookups
 * (e.g. matchresults -> matches -> teamAName).
 *
 * A field is only filled when the record has no value for it already, so
 * columns such as orders.customerName or tickets.attendeeName are never
 * overwritten.
 *
 * Tables that exist in more than one site type (appointments, orders,
 * orderitems, payments, attendance, reviews, proposals) list the foreign
 * keys of every type in one entry; keys a table doesn't have are ignored.
 */
const rel = (entity, field, source = "name", fallback) => ({
  entity,
  fields: { [field]: source },
  ...(fallback ? { fallback: { [field]: fallback } } : {}),
});

const via = (entity, fields) => ({ entity, fields });

const classLabel = (record) =>
  `${record.name || ""}${record.section ? ` - ${record.section}` : ""}`;

const addressLabel = (record) =>
  [record.line1, record.city, record.state, record.zipCode]
    .filter(Boolean)
    .join(", ");

const HYDRATION_RELATIONSHIPS = {
  /* ---------------------------- school ---------------------------- */
  classes: { classTeacherId: rel("teachers", "classTeacherName") },
  students: { classId: rel("classes", "className", classLabel) },
  subjects: {
    classId: rel("classes", "className", classLabel),
    teacherId: rel("teachers", "teacherName"),
  },
  attendance: {
    studentId: rel("students", "studentName"), // school
    classId: rel("classes", "className", classLabel), // school
    memberId: rel("members", "memberName"), // gym
  },
  exams: {
    classId: rel("classes", "className", classLabel),
    subjectId: rel("subjects", "subjectName"),
  },
  examresults: {
    studentId: rel("students", "studentName"),
    examId: via("exams", {
      examName: "name",
      subjectName: "subjectName",
      className: "className",
    }),
  },
  feestructures: { classId: rel("classes", "className", classLabel) },
  feepayments: {
    studentId: rel("students", "studentName"),
    feeStructureId: rel("feestructures", "feeStructureName"),
  },

  /* ---------------------------- medical --------------------------- */
  doctors: {
    departmentId: rel(
      "departments",
      "departmentName",
      "name",
      "General Department",
    ),
  },
  doctoravailability: { doctorId: rel("doctors", "doctorName") },
  appointments: {
    doctorId: rel("doctors", "doctorName"), // medical
    patientId: rel("patients", "patientName"), // medical
    serviceId: rel("services", "serviceName"), // spa
    therapistId: rel("therapists", "therapistName"), // spa
  },
  prescriptions: {
    appointmentId: rel("appointments", "appointmentDate", "appointmentDate"),
    doctorId: rel("doctors", "doctorName"),
    patientId: rel("patients", "patientName"),
  },

  /* --------------------------- ecommerce -------------------------- */
  products: {
    categoryId: rel(
      "productcategories",
      "categoryName",
      "name",
      "Uncategorized",
    ),
  },
  productimages: { productId: rel("products", "productName") },
  addresses: { customerId: rel("customers", "customerName") },
  carts: { customerId: rel("customers", "customerName") },
  cartitems: {
    cartId: via("carts", { customerName: "customerName" }),
    productId: rel("products", "productName"),
  },
  orders: {
    customerId: rel("customers", "customerName"), // ecommerce
    shippingAddressId: rel("addresses", "shippingAddress", addressLabel),
    couponId: rel("coupons", "couponCode", "code"),
    tableId: rel("restauranttables", "tableNumber", "tableNumber"), // restaurant
    reservationId: rel("reservations", "reservationName", "customerName"),
  },
  orderitems: {
    orderId: rel("orders", "orderNo", "orderNo"),
    productId: rel("products", "productName"), // ecommerce
    menuItemId: rel("menuitems", "menuItemName"), // restaurant
  },
  shipments: { orderId: rel("orders", "orderNo", "orderNo") },
  payments: {
    orderId: rel("orders", "orderNo", "orderNo"), // ecommerce
    bookingId: via("salonbookings", {
      customerName: "customerName",
      serviceName: "serviceName",
      stylistName: "stylistName",
    }), // salon
  },
  productreviews: {
    productId: rel("products", "productName"),
    customerId: rel("customers", "customerName"),
  },
  wishlists: {
    customerId: rel("customers", "customerName"),
    productId: rel("products", "productName"),
  },

  /* -------------------------- restaurant -------------------------- */
  menuitems: { categoryId: rel("menucategories", "categoryName") },

  /* ----------------------------- hotel ---------------------------- */
  rooms: { roomTypeId: rel("roomtypes", "roomTypeName") },
  bookings: {
    roomId: via("rooms", {
      roomNumber: "roomNumber",
      roomTypeName: "roomTypeName",
    }),
  },
  roomamenities: {
    roomTypeId: rel("roomtypes", "roomTypeName"),
    amenityId: rel("amenities", "amenityName"),
  },
  roominventory: {
    roomId: via("rooms", {
      roomNumber: "roomNumber",
      roomTypeName: "roomTypeName",
    }),
  },
  invoices: {
    bookingId: via("bookings", {
      guestName: "guestName",
      roomNumber: "roomNumber",
    }),
  },
  hotelreviews: { bookingId: via("bookings", { roomNumber: "roomNumber" }) },

  /* -------------------------- real estate ------------------------- */
  properties: { propertyTypeId: rel("propertytypes", "propertyTypeName") },
  propertyinquiries: {
    propertyId: rel("properties", "propertyTitle", "title"),
    agentId: rel("agents", "agentName"),
  },
  propertyviewings: {
    propertyId: rel("properties", "propertyTitle", "title"),
    agentId: rel("agents", "agentName"),
  },
  propertyfavorites: {
    propertyId: rel("properties", "propertyTitle", "title"),
  },

  /* ------------------------------ gym ----------------------------- */
  members: { planId: rel("membershipplans", "planName") },
  gymclasses: { trainerId: rel("trainers", "trainerName") },
  classbookings: {
    classId: rel("gymclasses", "className"),
    memberId: rel("members", "memberName"),
  },
  memberpayments: {
    memberId: rel("members", "memberName"),
    planId: rel("membershipplans", "planName"),
  },

  /* ------------------------------ blog ---------------------------- */
  blogposts: {
    categoryId: rel("blogcategories", "categoryName"),
    authorId: rel("authors", "authorName"),
  },
  comments: { postId: rel("blogposts", "postTitle", "title") },
  posttags: {
    postId: rel("blogposts", "postTitle", "title"),
    tagId: rel("tags", "tagName"),
  },

  /* --------------------------- portfolio -------------------------- */
  projects: { categoryId: rel("projectcategories", "categoryName") },

  /* ---------------------------- events ---------------------------- */
  events: { eventTypeId: rel("eventtypes", "eventTypeName") },
  registrations: { eventId: rel("events", "eventTitle", "title") },
  tickettypes: { eventId: rel("events", "eventTitle", "title") },
  tickets: {
    registrationId: via("registrations", { eventTitle: "eventTitle" }),
    ticketTypeId: rel("tickettypes", "ticketTypeName"),
  },

  /* ------------------------------ ngo ----------------------------- */
  donations: { causeId: rel("causes", "causeTitle", "title") },
  donationreceipts: {
    donationId: via("donations", {
      donorName: "donorName",
      causeTitle: "causeTitle",
    }),
  },
  volunteerassignments: {
    volunteerId: rel("volunteers", "volunteerName"),
    roleId: rel("volunteerroles", "roleName"),
    causeId: rel("causes", "causeTitle", "title"),
  },

  /* ------------------------------ spa ----------------------------- */
  services: { categoryId: rel("servicecategories", "categoryName") },
  therapistavailability: { therapistId: rel("therapists", "therapistName") },

  /* --------------------------- law firm --------------------------- */
  attorneys: { practiceAreaId: rel("practiceareas", "practiceAreaName") },
  caseinquiries: { practiceAreaId: rel("practiceareas", "practiceAreaName") },
  consultations: { attorneyId: rel("attorneys", "attorneyName") },
  casedocuments: {
    inquiryId: rel("caseinquiries", "clientName", "clientName"),
  },

  /* -------------------------- marketing --------------------------- */
  casestudies: { serviceId: rel("marketingservices", "serviceName") },
  leads: { serviceId: rel("marketingservices", "serviceName") },
  proposals: {
    leadId: rel("leads", "leadName"), // marketing
    requestId: rel("consultationrequests", "clientName"), // consulting
    consultantId: rel("consultants", "consultantName"), // consulting
  },
  clientinvoices: { proposalId: rel("proposals", "proposalNo", "proposalNo") },

  /* ----------------------------- salon ---------------------------- */
  salonbookings: {
    serviceId: rel("salonservices", "serviceName"),
    stylistId: rel("stylists", "stylistName"),
  },
  packageitems: {
    packageId: rel("salonpackages", "packageName"),
    serviceId: rel("salonservices", "serviceName"),
  },
  reviews: { stylistId: rel("stylists", "stylistName") },

  /* ----------------------------- news ----------------------------- */
  articles: { categoryId: rel("newscategories", "categoryName") },
  articletags: {
    articleId: rel("articles", "articleTitle", "title"),
    tagId: rel("newstags", "tagName"),
  },

  /* ---------------------------- finance --------------------------- */
  financeapplications: { productId: rel("financeproducts", "productName") },
  kycdocuments: {
    applicationId: via("financeapplications", {
      applicantName: "applicantName",
      productName: "productName",
    }),
  },
  transactions: {
    applicationId: via("financeapplications", {
      applicantName: "applicantName",
      productName: "productName",
    }),
  },

  /* -------------------------- agriculture ------------------------- */
  farmproducts: { categoryId: rel("cropcategories", "categoryName") },
  farminquiries: { productId: rel("farmproducts", "productName") },
  farmorderitems: {
    orderId: rel("farmorders", "orderNo", "orderNo"),
    productId: rel("farmproducts", "productName"),
  },

  /* -------------------------- consulting -------------------------- */
  consultationrequests: {
    serviceId: rel("consultingservices", "serviceName"),
    consultantId: rel("consultants", "consultantName"),
  },
  engagements: {
    proposalId: via("proposals", {
      proposalNo: "proposalNo",
      consultantName: "consultantName",
      clientName: "clientName",
    }),
  },

  /* ---------------------------- pet care -------------------------- */
  petappointments: {
    serviceId: rel("petservices", "serviceName"),
    veterinarianId: rel("veterinarians", "veterinarianName"),
  },
  petpayments: {
    appointmentId: via("petappointments", {
      petName: "petName",
      ownerName: "ownerName",
    }),
  },

  /* ---------------------------- daycare --------------------------- */
  admissionenquiries: { programId: rel("daycareprograms", "programName") },
  enrollments: { programId: rel("daycareprograms", "programName") },
  daycarepayments: {
    enrollmentId: via("enrollments", {
      childName: "childName",
      programName: "programName",
    }),
  },

  /* ----------------------------- dental --------------------------- */
  dentalappointments: {
    serviceId: rel("dentalservices", "serviceName"),
    dentistId: rel("dentists", "dentistName"),
  },
  treatmentplans: {
    appointmentId: rel(
      "dentalappointments",
      "appointmentDate",
      "appointmentDate",
    ),
    patientId: rel("dentalpatients", "patientName"),
    dentistId: rel("dentists", "dentistName"),
  },
  dentalpayments: {
    appointmentId: rel(
      "dentalappointments",
      "appointmentDate",
      "appointmentDate",
    ),
    patientId: rel("dentalpatients", "patientName"),
  },

  /* -------------------------- mobile apps ------------------------- */
  mobileapps: { categoryId: rel("appcategories", "categoryName") },
  appreviews: { appId: rel("mobileapps", "appName") },
  downloads: { appId: rel("mobileapps", "appName") },
  apppurchases: { appId: rel("mobileapps", "appName") },

  /* ------------------------ interior design ----------------------- */
  designprojects: { serviceId: rel("designservices", "serviceName") },
  designinquiries: { serviceId: rel("designservices", "serviceName") },
  sitevisits: {
    inquiryId: rel("designinquiries", "inquiryName"),
    projectId: rel("designprojects", "projectTitle", "title"),
  },
  moodboards: { projectId: rel("designprojects", "projectTitle", "title") },

  /* ----------------------------- music ---------------------------- */
  albums: { artistId: rel("artists", "artistName") },
  tracks: {
    artistId: rel("artists", "artistName"),
    albumId: rel("albums", "albumTitle", "title"),
  },
  eventshows: { artistId: rel("artists", "artistName") },

  /* --------------------------- streaming -------------------------- */
  movies: { genreId: rel("genres", "genreName") },
  watchlist: { movieId: rel("movies", "movieTitle", "title") },
  episodes: { movieId: rel("movies", "movieTitle", "title") },
  subscriptions: { planId: rel("subscriptionplans", "planName") },
  watchhistory: {
    movieId: rel("movies", "movieTitle", "title"),
    episodeId: rel("episodes", "episodeTitle", "title"),
  },

  /* ----------------------------- gaming --------------------------- */
  games: { categoryId: rel("gamecategories", "categoryName") },
  teams: { gameId: rel("games", "gameTitle", "title") },
  tournaments: { gameId: rel("games", "gameTitle", "title") },
  players: { teamId: rel("teams", "teamName") },
  teamrosters: {
    teamId: rel("teams", "teamName"),
    playerId: rel("players", "playerName", "gamerTag"),
  },
  matches: {
    tournamentId: rel("tournaments", "tournamentTitle", "title"),
    teamAId: rel("teams", "teamAName"),
    teamBId: rel("teams", "teamBName"),
  },
  matchresults: {
    matchId: via("matches", {
      tournamentTitle: "tournamentTitle",
      teamAName: "teamAName",
      teamBName: "teamBName",
      matchRound: "round",
      matchDate: "matchDate",
    }),
    winningTeamId: rel("teams", "winningTeamName"),
  },

  /* -------------- jewelry / furniture / grocery / cafe ------------ */
  jewelryproducts: { categoryId: rel("jewelrycategories", "categoryName") },
  jewelryinquiries: { productId: rel("jewelryproducts", "productName") },
  jewelryorderitems: { orderId: rel("jewelryorders", "orderNo", "orderNo") },
  furnitureproducts: { categoryId: rel("furniturecategories", "categoryName") },
  customorders: { productId: rel("furnitureproducts", "productName") },
  furnitureorderitems: {
    orderId: rel("furnitureorders", "orderNo", "orderNo"),
  },
  deliveries: { orderId: rel("furnitureorders", "orderNo", "orderNo") },
  groceryproducts: { categoryId: rel("grocerycategories", "categoryName") },
  groceryorders: { slotId: rel("deliveryslots", "deliverySlot", "slotLabel") },
  groceryorderitems: { orderId: rel("groceryorders", "orderNo", "orderNo") },
  cafeitems: { categoryId: rel("cafecategories", "categoryName") },
  cafeorders: {
    bookingId: rel("tablebookings", "bookingDate", "bookingDate"),
  },
  cafeorderitems: { orderId: rel("cafeorders", "orderNo", "orderNo") },
};

/* Statuses that should never be shown on a public page. */
const HIDDEN_STATUSES = new Set([
  "inactive",
  "draft",
  "archived",
  "unsubscribed",
  "spam",
  "pending",
  "rejected",
  "cancelled",
  "expired",
  "suspended",
  "paused",
]);

const isEmpty = (value) =>
  value === null || value === undefined || value === "";

const getNestedValue = (object, path) => {
  if (!object || !path) return undefined;
  return String(path)
    .split(".")
    .reduce((current, key) => current?.[key], object);
};

const normalizeResourceKey = (value) =>
  String(value ?? "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();

// Same lookup rules as resolveEntity: ignore case and punctuation, so a
// template using data-entity="Subjects" still gets its relationships.
const RELATIONSHIPS_BY_KEY = Object.fromEntries(
  Object.entries(HYDRATION_RELATIONSHIPS).map(([key, value]) => [
    normalizeResourceKey(key),
    value,
  ]),
);

const resolveEntity = (entity, siteData = {}) => {
  const aliases = {
    categories: "productcategories",
  };

  const requested = normalizeResourceKey(entity);

  // Existing aliases.
  const alias = aliases[entity];

  if (alias && Array.isArray(siteData[alias])) {
    return siteData[alias];
  }

  // Case-insensitive resource matching.
  // Case-insensitive resource matching.
  const matchedKey = Object.keys(siteData).find(
    (key) => normalizeResourceKey(key) === requested,
  );

  return matchedKey ? siteData[matchedKey] : undefined;
};

/* Value formatting */
const formatValue = (value, format, element) => {
  if (isEmpty(value)) return value;
  if (Array.isArray(value)) return value.join(", ");
  if (!format) return value;

  if (format === "currency") {
    const number = Number(value);
    if (Number.isNaN(number)) return value;
    try {
      return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: element.getAttribute("data-currency") || "INR",
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }).format(number);
    } catch {
      return value;
    }
  }

  if (format === "number") {
    const number = Number(value);
    return Number.isNaN(number) ? value : number.toLocaleString("en-IN");
  }

  if (format === "date") {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        });
  }

  if (format === "datetime") {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
        });
  }

  if (format === "time") return String(value).slice(0, 5);

  return value;
};

/* Relationship maps (keyed by normalized resource name) */
const createEntityMaps = (siteData) => {
  const maps = {};
  Object.entries(siteData).forEach(([entity, records]) => {
    if (!Array.isArray(records)) return;
    maps[normalizeResourceKey(entity)] = new Map(
      records.map((record) => [String(record.id), record]),
    );
  });
  if (!maps.productcategories && maps.categories) {
    maps.productcategories = maps.categories;
  }
  return maps;
};

/* Entity enrichment
 * Related records are enriched one level deep (MAX_RELATION_DEPTH) so a
 * relationship can copy a name the related record got from its own lookups.
 * The depth limit also makes circular relationships impossible.
 */
const MAX_RELATION_DEPTH = 1;

const enrichEntity = (entity, item, maps, depth = 0) => {
  const result = { ...item };
  const relationships =
    RELATIONSHIPS_BY_KEY[normalizeResourceKey(entity)] || {};
  Object.entries(relationships).forEach(([foreignKey, config]) => {
    const found = maps[normalizeResourceKey(config.entity)]?.get(
      String(item[foreignKey]),
    );
    const related =
      found && depth < MAX_RELATION_DEPTH
        ? enrichEntity(config.entity, found, maps, depth + 1)
        : found;
    if (related) {
      Object.entries(config.fields || {}).forEach(
        ([targetField, sourceField]) => {
          if (!isEmpty(result[targetField])) return;
          result[targetField] =
            typeof sourceField === "function"
              ? sourceField(related)
              : getNestedValue(related, sourceField);
        },
      );
    }
    Object.entries(config.fallback || {}).forEach(([field, fallback]) => {
      if (isEmpty(result[field])) {
        result[field] = fallback;
      }
    });
  });
  return result;
};

/* Resolve media images.
 * `baseUrl` is used ONLY in the editor preview, where root-relative
 * /uploads/… paths would otherwise resolve against the admin app origin
 * instead of the API/uploads server. On the live site (buildPageSrcDoc)
 * relative paths are correct, so baseUrl is omitted there.
 */
const resolveMediaImage = (url, baseUrl = "") => {
  if (typeof url !== "string" || !url) return "";
  if (url.startsWith("/uploads/")) {
    return baseUrl ? `${String(baseUrl).replace(/\/$/, "")}${url}` : url;
  }
  return /^https?:\/\/\S+$/i.test(url) ? url : "";
};

/* Safe attribute rendering.
 * For href cells we also fill the visible text (if the element is empty),
 * so phone/email links don't render as invisible empty anchors inside
 * CKEditor, which drops empty inline elements.
 */
const renderField = (element, item, baseUrl = "") => {
  const field = element.getAttribute("data-field");
  if (!field) return;
  const value = getNestedValue(item, field);
  const attr = element.getAttribute("data-attr");
  const fallback = element.getAttribute("data-fallback");

  if (!attr) {
    const shown = formatValue(
      value,
      element.getAttribute("data-format"),
      element,
    );
    element.textContent = isEmpty(shown) ? (fallback ?? "—") : String(shown);
    return;
  }

  const allowedAttributes = [
    "src",
    "href",
    "alt",
    "title",
    "target",
    "rel",
    "loading",
  ];
  if (!allowedAttributes.includes(attr)) return;

  let output = value;
  if (attr === "src" && !isEmpty(value)) {
    output = resolveMediaImage(value, baseUrl);
  }

  const prefix = element.getAttribute("data-prefix");
  if (attr === "href" && prefix && !isEmpty(value)) {
    const clean =
      prefix === "tel:"
        ? String(value).replace(/[^\d+]/g, "")
        : String(value).trim();
    output = `${prefix}${clean}`;
  }

  if (attr === "src" || attr === "href") {
    if (!isEmpty(output)) {
      try {
        const url = new URL(String(output), "https://hydration.invalid");
        const relative = !/^[a-z][a-z0-9+.-]*:/i.test(String(output));
        if (
          !relative &&
          !["http:", "https:", "mailto:", "tel:"].includes(url.protocol)
        ) {
          output = "";
        }
      } catch {
        output = "";
      }
    }
  }

  if (isEmpty(output) && !isEmpty(fallback)) {
    output = fallback;
  }

  if (isEmpty(output)) {
    element.removeAttribute(attr);
  } else {
    element.setAttribute(attr, String(output));
  }

  if (attr === "target" && output === "_blank") {
    element.setAttribute("rel", "noopener noreferrer");
  }

  // For links, ensure the element has visible text so CKEditor keeps it.
  if (attr === "href" && !isEmpty(value)) {
    const text = element.textContent.replace(/\u00a0/g, "").trim();
    if (!text) {
      element.textContent = String(value);
    }
  }
};

/* Render gallery */
const renderGallery = (items, baseUrl = "") => {
  if (!Array.isArray(items)) return "";
  const cards = items
    .filter(
      (item) => String(item.status ?? "active").toLowerCase() !== "inactive",
    )
    .map((item) => {
      const imageUrl = resolveMediaImage(item.imageUrl, baseUrl);
      if (!imageUrl) return "";
      const title =
        item.title || item.caption || item.altText || "Gallery image";
      const description = item.caption || item.title;
      const caption = description
        ? `<figcaption>${escapeHtml(description)}</figcaption>`
        : "";
      return `<figure><img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(
        item.altText || title,
      )}" loading="lazy" />${caption}</figure>`;
    })
    .filter(Boolean)
    .join("");
  if (!cards) return "";
  return `<section class="site-gallery"><div class="site-gallery-grid">${cards}</div></section>`;
};

/* Render slider */
const SLIDER_MARKER = /<!--\s*SITE_SLIDER\s*-->/i;

const toDim = (val, fallback) => {
  const n = parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const renderSlider = (items, resolveImage, escapeHtml) => {
  if (!Array.isArray(items)) return "";

  const valid = items
    .filter((item) => {
      if (!item) return false;
      const status = String(item.status ?? "active").toLowerCase();
      const isApproved = item.isApproved ?? item.approved ?? true;
      return status !== "inactive" && status !== "disabled" && isApproved !== false && isApproved !== 0;
    })
    .map((item) => {
      const src = resolveImage(item.imageUrl);
      const sortOrder = Number(
        item?.sortOrder ?? item?.displayOrder ?? item?.order ?? 0,
      );
      const w = toDim(item.width, 1920);
      const h = toDim(item.height, 600);
      return {
        ...item,
        src,
        sortOrder,
        width: w,
        height: h,
      };
    })
    .filter((item) => item.src)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (!valid.length) return "";

  const n = valid.length;
  const secondsPerSlide = 3;
  const duration = n * secondsPerSlide;
  const totalCount = n > 1 ? n + 1 : n;
  const sliderWidth = Math.max(...valid.map((item) => item.width));
  const sliderHeight = Math.max(...valid.map((item) => item.height));

  const slides = [
    ...valid.map((item, index) => {
      const title = item.title || `Slide ${index + 1}`;
      const widthPct = 100 / totalCount;
      return `<figure class="site-slide" style="flex: 0 0 ${widthPct}%; width: ${widthPct}%; height: ${sliderHeight}px;"><img src="${escapeHtml(item.src)}" alt="${escapeHtml(title)}" width="${item.width}" height="${item.height}" loading="eager" decoding="async"${index === 0 ? ' fetchpriority="high"' : ""} /><figcaption>${escapeHtml(title)}</figcaption></figure>`;
    }),
    (() => {
      const item = valid[0];
      const title = item.title || `Slide 1`;
      const widthPct = 100 / totalCount;
      return `<figure class="site-slide" style="flex: 0 0 ${widthPct}%; width: ${widthPct}%; height: ${sliderHeight}px;" aria-hidden="true"><img src="${escapeHtml(item.src)}" alt="" width="${item.width}" height="${item.height}" loading="lazy" decoding="async" /><figcaption>${escapeHtml(title)}</figcaption></figure>`;
    })(),
  ];

  const animationName = "tenant-site-slider";
  
  // Each slide holds for (secondsPerSlide - transitionDuration) and transitions for transitionDuration.
  const transitionDuration = 0.5; // seconds
  const holdDuration = secondsPerSlide - transitionDuration;
  const keyframes = ["0% { transform: translateX(0); }"];

  for (let index = 1; index <= n; index++) {
    const startHold = (((index - 1) * secondsPerSlide) / duration) * 100;
    const endHold = startHold + (holdDuration / duration) * 100;
    const endTransition = ((index * secondsPerSlide) / duration) * 100;

    const pos = -((index - 1) / totalCount) * 100;
    const nextPos = -(index / totalCount) * 100;

    keyframes.push(`
      ${startHold.toFixed(2)}% { transform: translateX(${pos}%); }
      ${endHold.toFixed(2)}% { transform: translateX(${pos}%); }
      ${endTransition.toFixed(2)}% { transform: translateX(${nextPos}%); }
    `);
  }

  // Last frame to loop
  keyframes.push(`100% { transform: translateX(${- (n / totalCount) * 100}%); }`);

  const animationStyle =
    n > 1
      ? `
        <style>
          @keyframes ${animationName} {
            ${keyframes.join("\n")}
          }
        </style>
      `
      : "";

  const trackStyle =
    n > 1
      ? `--slide-count: ${totalCount}; width: ${totalCount * 100}%; animation: ${animationName} ${duration}s linear infinite;`
      : `--slide-count: 1; width: 100%;`;

  return `${animationStyle}<section class="site-home-slider" aria-label="Image slider" style="max-width: ${sliderWidth}px;"><div class="site-slider-track" style="${trackStyle}">${slides.join(
    "",
  )}</div></section>`;
};

/* Recursive hydration */
const hydrateContainer = (container, siteData, maps, baseUrl = "") => {
  const entity = container.getAttribute("data-entity");
  const source = resolveEntity(entity, siteData);

  // Find the row template: prefer a direct child with [data-row], otherwise
  // the first descendant.
  let template = null;
  for (const child of Array.from(container.children)) {
    if (child.hasAttribute("data-row")) {
      template = child;
      break;
    }
  }
  if (!template) {
    template = container.querySelector("[data-row]");
  }
  if (!template) return;

  // If the resource hasn't loaded yet, leave the template alone so a
  // later hydration pass (or the live site) can fill it in.
  //if (!template || !Array.isArray(source)) return;

  const holder = template.parentElement;
  if (!holder) return;
  const rowTemplate = template.cloneNode(true);
  // Show a visible message instead of leaving blank rows.
  const showEmptyState = () => {
    const empty = container.ownerDocument.createElement("p");

    empty.className = "hydration-empty-state";

    empty.textContent =
      container.getAttribute("data-empty-text") || "No records available.";

    empty.style.cssText = "text-align:center;opacity:.7;padding:16px;";

    holder.replaceChildren(empty);
  };

  // Missing resource or invalid API response.
  if (!Array.isArray(source)) {
    console.warn(
      `[Page Hydration] Resource "${entity}" was not found.`,
      siteData,
    );

    showEmptyState();
    return;
  }

  // Filter records that should not appear publicly.
  const rows = source.filter((record) => {
    const hiddenByApproval =
      record.isApproved === false ||
      record.isApproved === 0 ||
      record.approved === false ||
      record.approved === 0;
    return (
      !hiddenByApproval &&
      !HIDDEN_STATUSES.has(String(record.status ?? "").toLowerCase())
    );
  });

  holder.replaceChildren();

  if (!rows.length) {
    showEmptyState();
    return;
  }

  rows.forEach((raw) => {
    const item = enrichEntity(entity, raw, maps);

    const row = rowTemplate.cloneNode(true);

    if (row.hasAttribute("data-field")) {
      renderField(row, item, baseUrl);
    }

    row.querySelectorAll("[data-field]").forEach((element) => {
      renderField(element, item, baseUrl);
    });

    row.querySelectorAll("[data-entity]").forEach((nestedContainer) => {
      hydrateContainer(nestedContainer, siteData, maps, baseUrl);
    });
    holder.appendChild(row);
  });
};

/* ------------------------------------------------------------------ */
/*  Editor round-trip helpers                                          */
/* ------------------------------------------------------------------ */

/**
 * Attribute used to remember the ORIGINAL (stored) markup of a generated
 * block while it is displayed hydrated inside the editor.
 * The "v1:" prefix guarantees the attribute is never empty, because empty
 * attributes can be dropped by the editor's HTML writer.
 * The admin component's `dehydrate()` reads this attribute.
 */
const PLACEHOLDER_ATTR = "data-tn-placeholder";

const encodePlaceholder = (original) =>
  `v1:${encodeURIComponent(original || "")}`;

/** Wrap generated html in a locked block that remembers what to store. */
const wrapBlock = (innerHtml, original = "") =>
  `<div class="tn-block" contenteditable="false" ${PLACEHOLDER_ATTR}="${escapeAttr(
    encodePlaceholder(original),
  )}">${innerHtml}</div>`;

const EMPTY_SLIDER_NOTE =
  '<p style="margin:8px 0;padding:12px;text-align:center;opacity:.6;border:1px dashed #94a3b8;">Image slider appears here (no active slides yet).</p>';

/**
 * Hydrate site data into HTML string.
 * Finds all top-level [data-entity] containers and populates them with data
 * from siteData. Nested [data-entity] containers are hydrated recursively.
 *
 * @param {string}  html     - Raw HTML from CKEditor or template
 * @param {Object}  siteData - Resource names as keys, arrays of records as values
 * @param {Object}  [options]
 * @param {boolean} [options.wrap=false] - Editor mode: wrap each hydrated top-level
 *        container in a locked block that stores its original markup, so it can be
 *        restored before saving. The public site never uses this.
 * @param {string}  [options.baseUrl=""] - API root used to make /uploads/… paths
 *        absolute in the editor preview.
 * @returns {string} Hydrated HTML
 */
export function hydrateSiteData(
  html,
  siteData = {},
  { wrap = false, baseUrl = "" } = {},
) {
  if (typeof html !== "string" || !html.includes("data-entity")) {
    return html;
  }
  const doc = new DOMParser().parseFromString(
    `<div id="hydration-root">${html}</div>`,
    "text/html",
  );
  const root = doc.getElementById("hydration-root");
  if (!root) return html;

  const maps = createEntityMaps(siteData);

  // Only top-level containers are wrapped; nested ones are hydrated in place.
  const containers = Array.from(root.querySelectorAll("[data-entity]")).filter(
    (container) => !container.parentElement.closest("[data-entity]"),
  );

  containers.forEach((container) => {
    // Capture the original markup BEFORE hydration changes it.
    const original = wrap ? container.outerHTML : "";

    hydrateContainer(container, siteData, maps, baseUrl);

    if (wrap) {
      const wrapper = doc.createElement("div");
      wrapper.className = "tn-block";
      wrapper.setAttribute("contenteditable", "false");
      wrapper.setAttribute(PLACEHOLDER_ATTR, encodePlaceholder(original));
      container.replaceWith(wrapper);
      wrapper.appendChild(container);
    }
  });

  return root.innerHTML;
}

/* ------------------------------------------------------------------ */
/*  Main exported functions                                            */
/* ------------------------------------------------------------------ */

/**
 * Build page HTML for CKEditor preview (admin panel).
 * Hydrates site data into the page content and adds slider/gallery if applicable.
 *
 * @param {Object} opts
 * @param {string} opts.html - Raw (stored) page HTML
 * @param {string} opts.pageTitle - Page title (used to detect home/gallery pages)
 * @param {Array} opts.slides - Slider items
 * @param {Array} opts.galleries - Gallery items
 * @param {Object} opts.siteData - Site data resources
 * @param {string} [opts.baseUrl=""] - API root used to make /uploads/… absolute
 * @returns {string} Hydrated HTML ready for CKEditor
 */
export function buildPageBody({
  html,
  pageTitle,
  slides = [],
  galleries = [],
  siteData = {},
  baseUrl = "",
}) {
  const safeHtml = typeof html === "string" ? html : "";
  const safeSlides = Array.isArray(slides) ? slides : [];
  const safeGalleries = Array.isArray(galleries) ? galleries : [];
  const safeData = siteData && typeof siteData === "object" ? siteData : {};

  const isHome = /home/i.test(pageTitle || "");
  const isGallery = /gall[ae]ry/i.test(pageTitle || "");

  // Resolve image URLs similar to the live site
  const resolveImage = (url) => {
    if (typeof url !== "string") return "";
    if (url.startsWith("/uploads/"))
      return baseUrl ? `${String(baseUrl).replace(/\/$/, "")}${url}` : url;
    return /^https?:\/\/\S+$/i.test(url) ? url : "";
  };

  const sliderHtml = renderSlider(
    safeSlides,
    (url) => resolveMediaImage(url, baseUrl),
    escapeHtml,
  );

  // Hydrate the page's [data-entity] tables; each one is wrapped for round-trip.
  const pageHtml =
    hydrateSiteData(safeHtml, safeData, { wrap: true, baseUrl }) ||
    "<p>This page has no content yet.</p>";

  // Slider: either replace the marker (restored on save) or auto-add on Home
  // (removed on save, because the live site adds it again by itself).
  const markerMatch = pageHtml.match(SLIDER_MARKER);
  let bodyHtml;
  if (markerMatch) {
    const block = wrapBlock(sliderHtml || EMPTY_SLIDER_NOTE, markerMatch[0]);
    bodyHtml = pageHtml.replace(SLIDER_MARKER, () => block);
  } else if (isHome && sliderHtml) {
    bodyHtml = `${wrapBlock(sliderHtml, "")}${pageHtml}`;
  } else {
    bodyHtml = pageHtml;
  }

  // Gallery: the live site appends it on gallery pages, so show it here too
  // (removed on save).
  const galleryHtml = isGallery ? renderGallery(safeGalleries, baseUrl) : "";

  return `${bodyHtml}${galleryHtml ? wrapBlock(galleryHtml, "") : ""}`;
}

/**
 * Build complete iframe srcdoc for client site rendering.
 * Includes full HTML document with CSS variables for theming.
 *
 * Note: on the live site, relative /uploads/… URLs are correct, so baseUrl
 * is intentionally NOT applied here.
 */
export function buildPageSrcDoc({
  html,
  themeConfig,
  pageTitle,
  galleries = [],
  slides = [],
  siteData = {},
}) {
  const safeHtml = typeof html === "string" ? html : "";
  const safeSlides = Array.isArray(slides) ? slides : [];
  const safeGalleries = Array.isArray(galleries) ? galleries : [];
  const safeData = siteData && typeof siteData === "object" ? siteData : {};

  const isHome = /home/i.test(pageTitle || "");
  const isGallery = /gall[ae]ry/i.test(pageTitle || "");

  const sliderHtml = renderSlider(
    safeSlides,
    (url) => resolveMediaImage(url),
    escapeHtml,
  );

  // Hydrate the page's [data-entity] tables BEFORE injecting into iframe
  const pageHtml =
    hydrateSiteData(safeHtml, safeData) ||
    "<p>This page has no content yet.</p>";

  const hasMarker = SLIDER_MARKER.test(pageHtml);

  const bodyHtml = hasMarker
    ? pageHtml.replace(SLIDER_MARKER, () => sliderHtml)
    : isHome
      ? `${sliderHtml}${pageHtml}`
      : pageHtml;

  const fullBodyHtml = `${bodyHtml}${
    isGallery ? renderGallery(safeGalleries) : ""
  }`;

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>
      :root {
        --site-primary: ${
          themeConfig?.primaryColor || themeConfig?.color || "#0284c7"
        };
        --site-secondary: ${
          themeConfig?.secondaryColor || themeConfig?.color || "#0369a1"
        };
        --site-bg: ${themeConfig?.background || "#ffffff"};
        --site-text: ${
          themeConfig?.textColor || themeConfig?.color || "#0f172a"
        };
        --site-header-bg: ${
          themeConfig?.headerBackground || themeConfig?.headerBg || "#ffffff"
        };
        --site-footer-bg: ${
          themeConfig?.footerBackground || themeConfig?.footerBg || "#0f172a"
        };
        --site-button-bg: ${
          themeConfig?.buttonBackground ||
          themeConfig?.primaryColor ||
          "#0284c7"
        };
        --site-button-text: ${themeConfig?.buttonTextColor || "#ffffff"};
      }
      * { box-sizing: border-box; }
      html { scroll-behavior: smooth; }
      body {
        width: 100%;
        margin: 0;
        padding: 0;
        overflow-x: hidden;
        background: var(--site-bg);
        color: var(--site-text);
        font-family: ${themeConfig?.fontFamily || "Arial, sans-serif"};
      }
      .site-page { padding: 16px; }
      img { max-width: 100%; height: auto; }
      table { max-width: 100%; }

      button, .btn {
        background: var(--site-button-bg);
        color: var(--site-button-text);
        border-radius: ${themeConfig?.borderRadius || "4px"};
        padding: 8px 16px;
        border: none;
        cursor: pointer;
      }

      .site-home-slider { width: 100%; margin: 22px auto 28px; overflow: hidden; border-radius: ${
        themeConfig?.borderRadius || "12px"
      }; background: #f0f0f0; }
      .site-slider-track { display: flex; width: 100%; }
      @media (hover: hover) {
        .site-home-slider:hover .site-slider-track { animation-play-state: paused !important; }
      }
      .site-slide { position: relative; flex: 0 0 100%; aspect-ratio: 21 / 9; overflow: hidden; }
      .site-slide img { width: 100%; height: 100%; object-fit: cover; }
      .site-slide span, .site-slide figcaption { position: absolute; inset: auto 0 0; display: flex; align-items: center; justify-content: center; padding: 18px; color: #fff; background: linear-gradient(transparent, rgba(0,0,0,.7)); font-size: 1.15rem; text-align: center; }
      .site-gallery { margin-top: 32px; }
      .site-gallery-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 16px; }
      .site-gallery figure { margin: 0; overflow: hidden; border-radius: ${
        themeConfig?.borderRadius || "10px"
      }; background: var(--site-header-bg); }
      .site-gallery img { display: block; width: 100%; height: 240px; object-fit: cover; transition: transform 0.4s ease; }
      .site-gallery figure:hover img { transform: scale(1.06); }
      .site-gallery figcaption { padding: 10px 12px; }

      .site-data-container { margin: 24px 0; }
      .site-data-container h2 { margin: 0 0 12px; font-size: 1.4rem; }
      .site-data-table { width: 100%; border-collapse: collapse; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; }
      .site-data-table thead { background: #f8fafc; }
      .site-data-table th { text-align: left; padding: 10px 12px; }
      .site-data-table td { padding: 10px 12px; vertical-align: top; }
      .site-data-table img { width: 80px; height: 60px; object-fit: cover; border-radius: 6px; display: block; }
      .site-data-table a { color: #0284c7; }
      .hydration-empty-state { text-align: center; opacity: 0.7; padding: 16px; }

      main, div, section, p, h1, h2, h3, h4, h5, h6, span, a, li, ul, ol {
        color: inherit;
      }
      body {
        color: var(--site-text);
        background-color: var(--site-bg);
      }
    </style>
  </head>
  <body><main class="site-page">${fullBodyHtml}</main></body>
</html>`;
}
