import http from "k6/http";
import { check } from "k6";

const origin = __ENV.AXIOS_LOAD_ORIGIN;
if (!origin) throw new Error("Set AXIOS_LOAD_ORIGIN to the disposable staging endpoint");
export const options = {
  discardResponseBodies: true,
  scenarios: {
    base: {
      executor: "constant-arrival-rate", rate: Number(__ENV.AXIOS_LOAD_RPS || 10),
      timeUnit: "1s", duration: __ENV.AXIOS_LOAD_DURATION || "20s", preAllocatedVUs: 8, maxVUs: 24,
    },
  },
  thresholds: { http_req_failed: ["rate<0.01"], http_req_duration: ["p(95)<500"], dropped_iterations: ["count==0"], checks: ["rate==1"] },
};

export default function () {
  const path = __ITER % 2 === 0 ? "/healthz" : "/";
  const response = http.get(origin + path, { tags: { name: path }, timeout: "5s" });
  check(response, { "edge returns OK": result => result.status === 200 });
}
