CREATE TABLE public.pump_readings (
  reading_id bigint PRIMARY KEY,
  pump_tag text NOT NULL,
  vibration_mm_s numeric(6,2) NOT NULL
);
COMMENT ON TABLE public.pump_readings IS 'Synthetic pump vibration readings for the Axios catalog verification.';
INSERT INTO public.pump_readings VALUES (1,'P-101',2.20),(2,'P-102',3.10),(3,'P-101',2.05);
CREATE VIEW public.pump_average AS
SELECT pump_tag, avg(vibration_mm_s) AS average_vibration FROM public.pump_readings GROUP BY pump_tag;
