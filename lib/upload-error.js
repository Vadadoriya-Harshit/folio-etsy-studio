// Never send raw provider errors, credentials, URLs, or form contents to the browser.
export function uploadError(err) {
  if (err?.message === "Incomplete media configuration")
    return [
      422,
      "Incomplete Cloudinary setup. Set all three CLOUDINARY variables or leave all three blank for MongoDB, then restart.",
    ];
  if (err?.name === "CloudUploadError")
    return [
      err.status === 401 || err.status === 403 ? 422 : 502,
      "Cloudinary upload failed. Check cloud name, API key, secret and account limits.",
    ];
  if (err?.code === 13)
    return [
      403,
      "MongoDB denied access. Check write permissions for photos and bulk in the configured Folio database.",
    ];
  if (/quota|space quota|storage limit/i.test(err?.message || ""))
    return [
      507,
      "Storage limit reached. Check MongoDB capacity before retrying.",
    ];
  if (err?.code === 121)
    return [
      422,
      "MongoDB rejected the document. Check collection validation in the Folio database.",
    ];
  if (err?.code === 11000)
    return [
      409,
      "A database index rejected this upload. Check for a duplicate batch or folder.",
    ];
  if (err?.code === 10334 || err?.code === 17419)
    return [
      413,
      "Image or document too large for storage. Reduce the file size.",
    ];
  if (err?.name === "ZodError" || err instanceof SyntaxError)
    return [400, "Check the batch name, folder path and master settings."];
  if (/^Mongo/.test(err?.name || ""))
    return [
      503,
      "MongoDB upload failed. Check database connectivity and permissions.",
    ];
  if (err?.message?.startsWith("Etsy shop changed"))
    return [409, "Shop changed. Reload before importing."];
  return [
    500,
    "Upload failed. Check the server terminal for the Folio upload stage.",
  ];
}
