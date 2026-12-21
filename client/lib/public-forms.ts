// These are public Web3Forms form identifiers. Never route general inquiries to the demo form.
const demoKey = process.env.NEXT_PUBLIC_WEB3FORMS_DEMO_KEY?.trim() || "c6ac99b7-95d8-4454-b052-5d55e07d0c8b";
const subjects = {
  demo: "Axios | Schedule a demo",
  career: "Axios | Career application",
  contact: "Axios | Contact inquiry",
};

type Fields = Record<string, string | undefined>;
type Receipt = { success: boolean; message: string; submission_id?: string };

async function post(url: string, fields: Fields): Promise<Receipt> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    body: JSON.stringify(fields),
  });
  if (!response.ok) throw new Error("Submission rejected");
  const receipt = await response.json();
  if (receipt?.success !== true) throw new Error("Submission unconfirmed");
  return receipt;
}

async function submit(kind: keyof typeof subjects, payload: Fields, emailFields: Fields) {
  const generalKey = process.env.NEXT_PUBLIC_WEB3FORMS_GENERAL_KEY?.trim();
  const separateKey = generalKey?.toLowerCase() === demoKey.toLowerCase() ? undefined : generalKey;
  const key = kind === "demo" ? demoKey : separateKey;
  const gateway = (process.env.NEXT_PUBLIC_GATEWAY_URL ??
    (process.env.NODE_ENV === "development" ? "http://localhost:8000" : "")).replace(/\/+$/, "");

  // A confirmed receipt from either destination is enough. Avoid duplicate submissions
  // when the database accepted a request but the notification provider was offline.
  const [record, notification] = await Promise.allSettled([
    post(`${gateway}/api/v1/forms/${kind}`, payload),
    key ? post("https://api.web3forms.com/submit", {
      ...emailFields,
      access_key: key,
      subject: subjects[kind],
      from_name: "Axios Website",
    }) : undefined,
  ]);
  const saved = record.status === "fulfilled" ? record.value : undefined;
  const notified = notification.status === "fulfilled" && !!notification.value;
  if (!saved && !notified) throw new Error("Submission unavailable. Please try again.");
  return {
    success: true,
    message: saved?.message ?? "Submission received.",
    submission_id: saved?.submission_id,
    notified,
  };
}

export function submitDemoRequest(payload: {
  firstName: string;
  lastName: string;
  email: string;
  company: string;
  companySize?: string;
  phone?: string;
  country?: string;
  sparkedInterest?: string;
}) {
  const { firstName, lastName, sparkedInterest, ...details } = payload;
  return submit("demo", payload, {
    name: `${firstName} ${lastName}`.trim(),
    ...details,
    message: sparkedInterest || "Please schedule a demo.",
  });
}

export function submitCareerApplication(payload: {
  name: string;
  email: string;
  phone?: string;
  linkedin?: string;
  department?: string;
  portfolioOrGithub?: string;
  desiredRole?: string;
  resumeUrl: string;
  messageToAxiosTeam?: string;
}) {
  const { resumeUrl, messageToAxiosTeam, ...details } = payload;
  // Keep the existing intake column and its 255-character limit.
  return submit("career", { ...details, cvFileName: resumeUrl, messageToAxiosTeam }, {
    ...details,
    resume_link: resumeUrl,
    message: messageToAxiosTeam || "Application for consideration.",
  });
}

export function submitContactInquiry(payload: {
  name: string;
  email: string;
  company?: string;
  phone?: string;
  industry?: string;
  company_size?: string;
  message: string;
}) {
  return submit("contact", payload, payload);
}
