BEGIN;
SET LOCAL lock_timeout='5s';

ALTER TABLE issues.activity
 ADD COLUMN previous_priority text,
 ADD COLUMN current_priority text,
 ADD COLUMN previous_assignee uuid REFERENCES identity.principals,
 ADD COLUMN current_assignee uuid REFERENCES identity.principals;

CREATE OR REPLACE FUNCTION issues.activity_log() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_TABLE_NAME='comments' THEN
   INSERT INTO issues.activity(tenant_id,workspace_id,issue_id,actor_id,kind)
   VALUES(NEW.tenant_id,NEW.workspace_id,NEW.issue_id,identity.actor(),'comment');
 ELSIF TG_OP='INSERT' THEN
   INSERT INTO issues.activity(tenant_id,workspace_id,issue_id,actor_id,kind,current_status,current_priority,current_assignee)
   VALUES(NEW.tenant_id,NEW.workspace_id,NEW.id,identity.actor(),'created',NEW.status,NEW.priority,NEW.assignee);
 ELSIF NEW.revision IS DISTINCT FROM OLD.revision THEN
   INSERT INTO issues.activity(tenant_id,workspace_id,issue_id,actor_id,kind,previous_status,current_status,
          previous_priority,current_priority,previous_assignee,current_assignee)
   VALUES(NEW.tenant_id,NEW.workspace_id,NEW.id,identity.actor(),'updated',OLD.status,NEW.status,
          OLD.priority,NEW.priority,OLD.assignee,NEW.assignee);
 END IF;
 RETURN NEW;
END $$;

ALTER TABLE notify.inbox DROP CONSTRAINT inbox_kind_check;
ALTER TABLE notify.inbox ADD CONSTRAINT inbox_kind_check CHECK(kind IN
 ('ingestion','compliance','maintenance','approval','integration','membership','assignment','ticket_status'));

ALTER POLICY inbox_visibility ON notify.inbox TO axios_runtime USING (
 recipient=identity.actor() AND knowledge.in_scope(tenant_id,workspace_id) AND (
   CASE kind
    WHEN 'ingestion' THEN knowledge.visible_version(subject_id)
    WHEN 'compliance' THEN EXISTS(SELECT FROM compliance.assessments a WHERE a.id=subject_id)
    WHEN 'maintenance' THEN EXISTS(SELECT FROM maintenance.assessments a WHERE a.id=subject_id)
    WHEN 'approval' THEN EXISTS(SELECT FROM integrations.runs r WHERE r.id=subject_id)
    WHEN 'integration' THEN EXISTS(SELECT FROM knowledge.sources s WHERE s.id=subject_id)
    WHEN 'assignment' THEN EXISTS(SELECT FROM issues.tickets t WHERE t.id=subject_id AND t.assignee=identity.actor())
    WHEN 'ticket_status' THEN EXISTS(SELECT FROM issues.tickets t WHERE t.id=subject_id AND identity.actor() IN (t.assignee,t.reporter))
    ELSE true
   END
 ));

CREATE FUNCTION notify.ticket_status_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM notify.enqueue(NEW.tenant_id,NEW.workspace_id,NEW.reporter,'ticket_status','info',
   NEW.id,'ticket-status:'||NEW.id||':'||NEW.revision);
 IF NEW.assignee IS DISTINCT FROM NEW.reporter THEN
   PERFORM notify.enqueue(NEW.tenant_id,NEW.workspace_id,NEW.assignee,'ticket_status','info',
     NEW.id,'ticket-status:'||NEW.id||':'||NEW.revision);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION notify.ticket_status_event() FROM PUBLIC;
CREATE TRIGGER ticket_status_notice AFTER UPDATE OF status ON issues.tickets
 FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION notify.ticket_status_event();

ALTER POLICY issue_update ON issues.tickets TO axios_runtime USING (
 knowledge.in_scope(tenant_id,workspace_id) AND (NOT private OR reporter=identity.actor())
 AND access.allowed('documents.upload')
 AND (reporter=identity.actor() OR assignee=identity.actor() OR access.allowed('organization.manage'))
 AND issues.visible_links(asset_id,attachment_id,compliance_id,maintenance_id,message_id)
);
COMMIT;
