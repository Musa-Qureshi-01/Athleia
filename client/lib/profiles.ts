export type CompanyProfile = {
  companyName: string;
  logoUrl: string;
  industry: string;
  website: string;
  headquarters: string;
  description: string;
  supportEmail: string;
  founderEmail: string;
  contactPhone: string;
};

export type UserProfile = {
  fullName: string;
  jobTitle: string;
  department: string;
  phone: string;
  bio: string;
  avatarUrl: string;
};

export const DEFAULT_COMPANY_PROFILE: CompanyProfile = {
  companyName: "AxiosAI Pvt. Ltd",
  logoUrl: "/axios-mark.png",
  industry: "Enterprise Industrial Intelligence",
  website: "https://axiosai.xyz",
  headquarters: "",
  description: "Enterprise knowledge discovery, grounded reasoning, and operational intelligence.",
  supportEmail: "support.axiosai@gmail.com",
  founderEmail: "founder@axiosai.xyz",
  contactPhone: "+1 (800) 555-0199",
};

const companyKey = (workspace: string) =>
  "axios.company.profile.v1." + (workspace || "default").toLowerCase().replace(/[^a-z0-9]+/g, "-");

const userKey = (scope: string) => "axios.user.profile.v1." + (scope || "default");

export function readCompanyProfile(workspace: string): CompanyProfile {
  const base: CompanyProfile = {
    ...DEFAULT_COMPANY_PROFILE,
    companyName: workspace || DEFAULT_COMPANY_PROFILE.companyName,
  };
  if (typeof window === "undefined") return base;
  try {
    const raw = localStorage.getItem(companyKey(workspace));
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<CompanyProfile>;
    return { ...base, ...parsed, companyName: parsed.companyName || base.companyName };
  } catch {
    return base;
  }
}

export function saveCompanyProfile(workspace: string, profile: CompanyProfile) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(companyKey(workspace), JSON.stringify(profile));
  } catch {}
  window.dispatchEvent(new Event("console-preferences"));
}

export function readUserProfile(scope: string, fallbackName = ""): UserProfile {
  const base: UserProfile = {
    fullName: fallbackName,
    jobTitle: "",
    department: "",
    phone: "",
    bio: "",
    avatarUrl: "",
  };
  if (typeof window === "undefined") return base;
  try {
    const raw = localStorage.getItem(userKey(scope));
    if (!raw) return base;
    return { ...base, ...(JSON.parse(raw) as Partial<UserProfile>) };
  } catch {
    return base;
  }
}

export function saveUserProfile(scope: string, profile: UserProfile) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(userKey(scope), JSON.stringify(profile));
  } catch {}
  window.dispatchEvent(new Event("console-preferences"));
}

export function readImageAsDataUrl(file: File, maxBytes = 250_000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Please choose an image file (PNG, JPG, SVG, or WebP)."));
      return;
    }
    if (file.size > maxBytes) {
      reject(new Error("Image must be 250 KB or smaller."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });
}
