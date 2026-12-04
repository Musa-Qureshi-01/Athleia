BEGIN;
ALTER TABLE maintenance.assessments
  ADD COLUMN observation_ids uuid[],
  ADD COLUMN trend_per_hour double precision,
  ADD CONSTRAINT assessment_window CHECK (
    observation_ids IS NULL OR (
      cardinality(observation_ids)=sample_count AND
      array_position(observation_ids,NULL) IS NULL AND
      observation_ids[1]=first_observation AND observation_ids[sample_count]=last_observation
    )
  );
COMMIT;
