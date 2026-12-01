export const renderSlider = (slides = [], resolveMediaImage, escapeHtml) => {
  if (!Array.isArray(slides) || !slides.length) return "";

  const escape = (value) =>
    typeof escapeHtml === "function"
      ? escapeHtml(value)
      : String(value ?? "").replace(
          /[&<>"']/g,
          (char) =>
            ({
              "&": "&amp;",
              "<": "&lt;",
              ">": "&gt;",
              '"': "&quot;",
              "'": "&#39;",
            })[char],
        );

  // Normalize, filter active status, sort by display order, and map valid slider images.
  const items = slides
    .filter((slide) => {
      if (!slide) return false;
      const status = String(slide.status ?? "active").toLowerCase();
      const isApproved = slide.isApproved ?? slide.approved ?? true;
      return status !== "inactive" && status !== "disabled" && isApproved !== false && isApproved !== 0;
    })
    .map((slide) => {
      const rawImage =
        slide?.imageUrl ??
        slide?.image_url ??
        slide?.imagePath ??
        slide?.image ??
        slide?.photoUrl ??
        slide?.fileUrl ??
        "";

      const imageUrl = resolveMediaImage(rawImage);
      const sortOrder = Number(
        slide?.sortOrder ?? slide?.displayOrder ?? slide?.order ?? 0,
      );
      const rawWidth = Number(slide?.width || 0);
      const rawHeight = Number(slide?.height || 0);

      return {
        imageUrl,
        title: slide?.title || slide?.caption || "",
        altText: slide?.altText || slide?.alt_text || "",
        sortOrder,
        width: Number.isFinite(rawWidth) && rawWidth > 0 ? rawWidth : 1600,
        height: Number.isFinite(rawHeight) && rawHeight > 0 ? rawHeight : 360,
      };
    })
    .filter((slide) => slide.imageUrl)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (!items.length) return "";

  const count = items.length;
  const secondsPerSlide = 3;
  const duration = count * secondsPerSlide;
  const animationName = "tenant-site-slider";
  const totalCount = count > 1 ? count + 1 : count;
  const sliderWidth = Math.max(...items.map((slide) => slide.width));
  const sliderHeight = Math.max(...items.map((slide) => slide.height));

  // Generate animation frames:
  // Each slide holds for (secondsPerSlide - transitionDuration) and transitions for transitionDuration.
  const transitionDuration = 0.5; // seconds
  const holdDuration = secondsPerSlide - transitionDuration;
  const keyframes = ["0% { transform: translateX(0); }"];

  for (let index = 1; index <= count; index++) {
    const startHold = ((index - 1) * secondsPerSlide) / duration * 100;
    const endHold = (startHold + (holdDuration / duration) * 100);
    const endTransition = (index * secondsPerSlide / duration) * 100;
    
    const pos = -((index - 1) / totalCount) * 100;
    const nextPos = -(index / totalCount) * 100;

    keyframes.push(`
      ${startHold.toFixed(2)}% { transform: translateX(${pos}%); }
      ${endHold.toFixed(2)}% { transform: translateX(${pos}%); }
      ${endTransition.toFixed(2)}% { transform: translateX(${nextPos}%); }
    `);
  }
  
  // End on the duplicate first slide so the next iteration resets invisibly.
  keyframes.push(`100% { transform: translateX(${-(count / totalCount) * 100}%); }`);

  const renderSlide = (slide, index, duplicate = false) => {
    const caption = slide.title
      ? `<figcaption>${escape(slide.title)}</figcaption>`
      : "";

    const slideStyle = `flex: 0 0 ${100 / totalCount}%; width: ${100 / totalCount}%; height: ${sliderHeight}px;`;

    return `
      <figure
        class="site-slide"
        style="${slideStyle}"
        ${duplicate ? 'aria-hidden="true"' : ""}
      >
        <img
          src="${escape(slide.imageUrl)}"
          alt="${escape(
            duplicate
              ? ""
              : slide.altText || slide.title || `Slide ${index + 1}`,
          )}"
          width="${slide.width}"
          height="${slide.height}"
          loading="${index === 0 ? "eager" : "lazy"}"
          decoding="async"
        />
        ${caption}
      </figure>
    `;
  };

  // Duplicate the first image so the final transition
  // returns to the first image without a visible jump.
  const slidesHtml = [
    ...items.map((slide, index) => renderSlide(slide, index)),
    renderSlide(items[0], 0, true),
  ].join("");

  const animationStyle =
    count > 1
      ? `
        <style>
          @keyframes ${animationName} {
            ${keyframes.join("\n")}
          }
        </style>
      `
      : "";

  return `
    ${animationStyle}

    <section
      class="site-home-slider"
      aria-label="Featured images"
      style="max-width: ${sliderWidth}px;"
    >
      <div class="site-slider-viewport">
        <div
          class="site-slider-track"
          style="--slide-count: ${totalCount}; width: ${totalCount * 100}%; ${
            count > 1
              ? `animation: ${animationName} ${duration}s linear infinite;`
              : ""
          }"
        >
          ${slidesHtml}
        </div>
      </div>

    </section>
  `;
};
