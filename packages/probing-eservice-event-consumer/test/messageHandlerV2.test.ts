import { afterEach, describe, expect, it, vi } from "vitest";
import { probingEserviceOperationsApi } from "pagopa-interop-probing-api-clients";
import {
  OperationsService,
  operationsServiceBuilder,
} from "../src/services/operationsService.js";
import { config } from "../src/utilities/config.js";
import {
  createEserviceAddedEventV2,
  createV2Event,
  mockEserviceCloneV2,
  mockEserviceDeleteV2,
} from "./utils.js";
import { v4 as uuidv4 } from "uuid";
import { AppContext, genericLogger } from "pagopa-interop-probing-commons";
import { mockApiClientError } from "pagopa-interop-probing-commons-test";
import { kafkaMessageMissingData } from "pagopa-interop-probing-models";
import { handleMessageV2 } from "../src/handlers/messageHandlerV2.js";
import {
  EServiceDescriptorStateV2,
  EServiceEventV2,
} from "@pagopa/interop-outbound-models";
import {
  errorDeleteEserviceVersion,
  errorSaveEservice,
} from "../src/models/domain/errors.js";

const apiClient = probingEserviceOperationsApi.createEServicesApiClient(
  config.operationsBaseUrl,
);

describe("Message handler V2 - EService tests", () => {
  const operationsService: OperationsService =
    operationsServiceBuilder(apiClient);

  const ctx: AppContext = {
    serviceName: config.applicationName,
    correlationId: uuidv4(),
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("EserviceAdded Event", () => {
    it("save a new Eservice for EServiceAdded event should return a successfully response", async () => {
      const eServiceId = uuidv4();
      const descriptorId = uuidv4();
      const producerId = "producer-test-idV2";

      const eServiceV2 = createV2Event(
        eServiceId,
        descriptorId,
        producerId,
        EServiceDescriptorStateV2.DRAFT,
      );

      const eServiceV2Event = createEserviceAddedEventV2(eServiceV2);

      vi.spyOn(apiClient, "saveEservice").mockResolvedValueOnce(undefined);

      await expect(
        handleMessageV2(eServiceV2Event, operationsService, ctx, genericLogger),
      ).resolves.not.toThrow();

      expect(apiClient.saveEservice).toHaveBeenCalledTimes(1);
    });

    it("should skip archived descriptors on EServiceAdded", async () => {
      const eServiceId = uuidv4();
      const descriptorId = uuidv4();
      const producerId = "producer-test-idV2";

      const eServiceV2 = createV2Event(
        eServiceId,
        descriptorId,
        producerId,
        EServiceDescriptorStateV2.ARCHIVED,
      );

      const eServiceV2Event = createEserviceAddedEventV2(eServiceV2);

      vi.spyOn(apiClient, "saveEservice").mockResolvedValueOnce(undefined);

      await expect(
        handleMessageV2(eServiceV2Event, operationsService, ctx, genericLogger),
      ).resolves.not.toThrow();

      expect(apiClient.saveEservice).toHaveBeenCalledTimes(0);
    });

    it("save a new Eservice for EServiceAdded event should return an exception kafkaMessageMissingData", async () => {
      const eServiceId = uuidv4();
      const descriptorId = uuidv4();
      const producerId = "producer-test-idV2";

      const eServiceV2 = createV2Event(
        eServiceId,
        descriptorId,
        producerId,
        EServiceDescriptorStateV2.DRAFT,
      );

      const eServiceV2Event = createEserviceAddedEventV2(eServiceV2);

      await expect(
        handleMessageV2(
          { ...eServiceV2Event, data: {} as any }, // eslint-disable-line @typescript-eslint/no-explicit-any
          operationsService,
          ctx,
          genericLogger,
        ),
      ).rejects.toThrow(
        kafkaMessageMissingData(config.kafkaTopic, eServiceV2Event.type),
      );
    });

    it("save a new Eservice for EServiceAdded event should return an exception errorSaveEservice with validation body error", async () => {
      const eServiceId = uuidv4();
      const descriptorId = uuidv4();
      const producerId = "producer-test-idV2";

      const eServiceV2 = createV2Event(
        eServiceId,
        descriptorId,
        producerId,
        EServiceDescriptorStateV2.DRAFT,
      );

      const eServiceV2Event = createEserviceAddedEventV2(eServiceV2);

      const zodiosValidationError =
        "Error: Zodios: Invalid Body parameter 'body'";

      await expect(
        handleMessageV2(eServiceV2Event, operationsService, ctx, genericLogger),
      ).rejects.toThrow(
        errorSaveEservice(eServiceId, producerId, zodiosValidationError),
      );
    });

    it("save a new Eservice for EServiceAdded event should return generic exception errorSaveEservice", async () => {
      const eServiceId = uuidv4();
      const descriptorId = uuidv4();
      const producerId = "producer-test-idV2";

      const eServiceV2 = createV2Event(
        eServiceId,
        descriptorId,
        producerId,
        EServiceDescriptorStateV2.DRAFT,
      );

      const eServiceV2Event = createEserviceAddedEventV2(eServiceV2);

      const apiClientError = mockApiClientError(500, "Internal server error");

      vi.spyOn(apiClient, "saveEservice").mockRejectedValueOnce(apiClientError);

      await expect(
        handleMessageV2(eServiceV2Event, operationsService, ctx, genericLogger),
      ).rejects.toThrow(
        errorSaveEservice(eServiceId, producerId, apiClientError),
      );
    });
  });

  describe("EServiceDeleted Event", () => {
    it("delete an Eservice for EServiceDeleted event should return a successfully response", async () => {
      vi.spyOn(apiClient, "deleteEservice").mockResolvedValueOnce(undefined);

      await expect(
        handleMessageV2(
          mockEserviceDeleteV2,
          operationsService,
          ctx,
          genericLogger,
        ),
      ).resolves.not.toThrow();

      expect(apiClient.deleteEservice).toBeCalled();
    });

    it("delete an Eservice for EServiceDeleted event should return an exception errorDeleteEservice", async () => {
      const apiClientError = mockApiClientError(500, "Internal server error");

      vi.spyOn(apiClient, "deleteEservice").mockRejectedValueOnce(
        apiClientError,
      );

      await expect(
        handleMessageV2(
          mockEserviceDeleteV2,
          operationsService,
          ctx,
          genericLogger,
        ),
      ).rejects.toMatchObject({
        code: "errorDeleteEservice",
      });
    });
  });

  describe("EServiceDescriptorArchived Event", () => {
    it("should delete a version for EServiceDescriptorArchived event", async () => {
      const eServiceId = uuidv4();
      const descriptorId = uuidv4();
      const producerId = "producer-test-idV2";

      const eservice = createV2Event(
        eServiceId,
        descriptorId,
        producerId,
        EServiceDescriptorStateV2.PUBLISHED,
      );

      const archivedEvent = {
        event_version: 2,
        version: 1,
        type: "EServiceDescriptorArchived",
        timestamp: new Date(),
        stream_id: "1",
        data: { descriptorId, eservice },
      } as EServiceEventV2;

      vi.spyOn(apiClient, "deleteEserviceVersion").mockResolvedValueOnce(
        undefined,
      );

      await expect(
        handleMessageV2(archivedEvent, operationsService, ctx, genericLogger),
      ).resolves.not.toThrow();

      expect(apiClient.deleteEserviceVersion).toHaveBeenCalledTimes(1);
    });

    it("should wrap errors in errorDeleteEserviceVersion", async () => {
      const eServiceId = uuidv4();
      const descriptorId = uuidv4();
      const producerId = "producer-test-idV2";

      const eservice = createV2Event(
        eServiceId,
        descriptorId,
        producerId,
        EServiceDescriptorStateV2.PUBLISHED,
      );

      const archivedEvent = {
        event_version: 2,
        version: 1,
        type: "EServiceDescriptorArchived",
        timestamp: new Date(),
        stream_id: "1",
        data: { descriptorId, eservice },
      } as EServiceEventV2;

      const apiClientError = mockApiClientError(500, "Internal server error");
      vi.spyOn(apiClient, "deleteEserviceVersion").mockRejectedValueOnce(
        apiClientError,
      );

      await expect(
        handleMessageV2(archivedEvent, operationsService, ctx, genericLogger),
      ).rejects.toThrow(
        errorDeleteEserviceVersion(eServiceId, descriptorId, apiClientError),
      );
    });
  });

  describe("EServiceDescriptorArchivingScheduled Event", () => {
    it("should upsert an ACTIVE version when descriptor is ARCHIVING", async () => {
      const eServiceId = uuidv4();
      const descriptorId = uuidv4();
      const producerId = "producer-test-idV2";

      const eservice = createV2Event(
        eServiceId,
        descriptorId,
        producerId,
        EServiceDescriptorStateV2.ARCHIVING,
      );

      const evt = {
        event_version: 2,
        version: 1,
        type: "EServiceDescriptorArchivingScheduled",
        timestamp: new Date(),
        stream_id: "1",
        data: { descriptorId, eservice },
      } as EServiceEventV2;

      vi.spyOn(apiClient, "saveEservice").mockResolvedValueOnce(undefined);

      await expect(
        handleMessageV2(evt, operationsService, ctx, genericLogger),
      ).resolves.not.toThrow();

      expect(apiClient.saveEservice).toHaveBeenCalledTimes(1);
      expect(apiClient.saveEservice).toHaveBeenCalledWith(
        expect.objectContaining({
          state: "ACTIVE",
        }),
        expect.anything(),
      );
    });

    it("should upsert an INACTIVE version when descriptor is ARCHIVING_SUSPENDED", async () => {
      const eServiceId = uuidv4();
      const descriptorId = uuidv4();
      const producerId = "producer-test-idV2";

      const eservice = createV2Event(
        eServiceId,
        descriptorId,
        producerId,
        EServiceDescriptorStateV2.ARCHIVING_SUSPENDED,
      );

      const evt = {
        event_version: 2,
        version: 1,
        type: "EServiceDescriptorArchivingScheduled",
        timestamp: new Date(),
        stream_id: "1",
        data: { descriptorId, eservice },
      } as EServiceEventV2;

      vi.spyOn(apiClient, "saveEservice").mockResolvedValueOnce(undefined);

      await expect(
        handleMessageV2(evt, operationsService, ctx, genericLogger),
      ).resolves.not.toThrow();

      expect(apiClient.saveEservice).toHaveBeenCalledTimes(1);
      expect(apiClient.saveEservice).toHaveBeenCalledWith(
        expect.objectContaining({
          state: "INACTIVE",
        }),
        expect.anything(),
      );
    });

    it("should upsert an INACTIVE version when descriptor archiving is canceled back to SUSPENDED", async () => {
      const eServiceId = uuidv4();
      const descriptorId = uuidv4();
      const producerId = "producer-test-idV2";

      const eservice = createV2Event(
        eServiceId,
        descriptorId,
        producerId,
        EServiceDescriptorStateV2.SUSPENDED,
      );

      const evt = {
        event_version: 2,
        version: 1,
        type: "EServiceDescriptorArchivingCanceled",
        timestamp: new Date(),
        stream_id: "1",
        data: { descriptorId, eservice },
      } as EServiceEventV2;

      vi.spyOn(apiClient, "saveEservice").mockResolvedValueOnce(undefined);

      await expect(
        handleMessageV2(evt, operationsService, ctx, genericLogger),
      ).resolves.not.toThrow();

      expect(apiClient.saveEservice).toHaveBeenCalledTimes(1);
      expect(apiClient.saveEservice).toHaveBeenCalledWith(
        expect.objectContaining({
          state: "INACTIVE",
        }),
        expect.anything(),
      );
    });
  });

  describe("MaintenanceEServiceDescriptorUnarchived Event", () => {
    it("should restore an ACTIVE version when descriptor is PUBLISHED", async () => {
      const eServiceId = uuidv4();
      const descriptorId = uuidv4();
      const producerId = "producer-test-idV2";

      const eservice = createV2Event(
        eServiceId,
        descriptorId,
        producerId,
        EServiceDescriptorStateV2.PUBLISHED,
      );

      const evt = {
        event_version: 2,
        version: 1,
        type: "MaintenanceEServiceDescriptorUnarchived",
        timestamp: new Date(),
        stream_id: "1",
        data: { descriptorId, eservice },
      } as EServiceEventV2;

      vi.spyOn(apiClient, "saveEservice").mockResolvedValueOnce(undefined);

      await expect(
        handleMessageV2(evt, operationsService, ctx, genericLogger),
      ).resolves.not.toThrow();

      expect(apiClient.saveEservice).toHaveBeenCalledTimes(1);
      expect(apiClient.saveEservice).toHaveBeenCalledWith(
        expect.objectContaining({
          state: "ACTIVE",
        }),
        expect.anything(),
      );
    });
  });

  describe("EServiceDescriptorArchivingCompleted Event", () => {
    it("should delete a version", async () => {
      const eServiceId = uuidv4();
      const descriptorId = uuidv4();
      const producerId = "producer-test-idV2";

      const eservice = createV2Event(
        eServiceId,
        descriptorId,
        producerId,
        EServiceDescriptorStateV2.ARCHIVED,
      );

      const evt = {
        event_version: 2,
        version: 1,
        type: "EServiceDescriptorArchivingCompleted",
        timestamp: new Date(),
        stream_id: "1",
        data: { descriptorId, eservice },
      } as EServiceEventV2;

      vi.spyOn(apiClient, "deleteEserviceVersion").mockResolvedValueOnce(
        undefined,
      );

      await expect(
        handleMessageV2(evt, operationsService, ctx, genericLogger),
      ).resolves.not.toThrow();

      expect(apiClient.deleteEserviceVersion).toHaveBeenCalledTimes(1);
    });
  });

  describe("EServiceArchivingCompleted Event", () => {
    it("should delete the whole eservice", async () => {
      const eServiceId = uuidv4();
      const descriptorId = uuidv4();
      const producerId = "producer-test-idV2";

      const eservice = createV2Event(
        eServiceId,
        descriptorId,
        producerId,
        EServiceDescriptorStateV2.ARCHIVED,
      );

      const evt = {
        event_version: 2,
        version: 1,
        type: "EServiceArchivingCompleted",
        timestamp: new Date(),
        stream_id: "1",
        data: { eservice },
      } as EServiceEventV2;

      vi.spyOn(apiClient, "deleteEservice").mockResolvedValueOnce(undefined);

      await expect(
        handleMessageV2(evt, operationsService, ctx, genericLogger),
      ).resolves.not.toThrow();

      expect(apiClient.deleteEservice).toHaveBeenCalledTimes(1);
    });
  });

  describe("EserviceClone Event", () => {
    it("clone an Eservice for EserviceClone event should return a successfully response", async () => {
      vi.spyOn(apiClient, "saveEservice").mockResolvedValue(undefined);

      await handleMessageV2(
        mockEserviceCloneV2,
        operationsService,
        ctx,
        genericLogger,
      );

      expect(apiClient.saveEservice).toHaveBeenCalledTimes(2);
    });
  });

  describe("Events to be ignored", () => {
    it("invoking handleMessageV1 should ignore specific event types and log an info message for each ignored event", async () => {
      const spy = vi.spyOn(genericLogger, "info");

      const events = [
        { type: "EServiceDescriptorDocumentAdded" },
        { type: "EServiceDescriptorDocumentDeleted" },
        { type: "EServiceDescriptorDocumentUpdated" },
        { type: "EServiceDescriptorInterfaceAdded" },
        { type: "EServiceDescriptorInterfaceDeleted" },
        { type: "EServiceDescriptorInterfaceUpdated" },
        { type: "EServiceDescriptorQuotasUpdated" },
        { type: "DraftEServiceUpdated" },
        { type: "EServiceDraftDescriptorDeleted" },
        { type: "EServiceDescriptorAdded" },
        { type: "EServiceDescriptorActivated" },
        { type: "EServiceDescriptorSuspended" },
        { type: "EServiceDraftDescriptorUpdated" },
        { type: "EServiceDescriptorAttributesUpdated" },
        { type: "EServiceDescriptorSubmittedByDelegate" },
        { type: "EServiceDescriptorApprovedByDelegator" },
        { type: "EServiceDescriptorRejectedByDelegator" },
        { type: "EServiceIsConsumerDelegableEnabled" },
        { type: "EServiceIsConsumerDelegableDisabled" },
        { type: "EServiceIsClientAccessDelegableEnabled" },
        { type: "EServiceIsClientAccessDelegableDisabled" },
        { type: "EServiceDescriptorQuotasUpdatedByTemplateUpdate" },
        { type: "EServiceDescriptorAttributesUpdatedByTemplateUpdate" },
        { type: "EServiceDescriptorDocumentAddedByTemplateUpdate" },
        { type: "EServiceDescriptorDocumentUpdatedByTemplateUpdate" },
        { type: "EServiceDescriptorDocumentDeletedByTemplateUpdate" },
        { type: "EServiceDescriptorAgreementApprovalPolicyUpdated" },
        { type: "EServiceSignalHubEnabled" },
        { type: "EServiceSignalHubDisabled" },
        { type: "EServicePersonalDataFlagUpdatedAfterPublication" },
        { type: "EServicePersonalDataFlagUpdatedByTemplateUpdate" },
        { type: "EServiceInstanceLabelUpdated" },
        { type: "EServiceDescriptorAsyncExchangeCallbackInterfaceAdded" },
        { type: "EServiceDescriptorAsyncExchangeCallbackInterfaceUpdated" },
        { type: "EServiceDescriptorAsyncExchangeCallbackInterfaceDeleted" },
        { type: "EServiceDescriptorAttributeDailyCallsPerConsumerUpdated" },
        { type: "EServiceDescriptorArchivingRequestedByDelegate" },
        { type: "EServiceDescriptorArchivingRequestRejectedByDelegator" },
        { type: "EServiceDescriptorArchivingRequestApprovedByDelegator" },
        { type: "EServiceDescriptorArchivingRequestCanceledByDelegate" },
        {
          type: "EServiceDescriptorArchivingRequestCanceledByRevokedDelegation",
        },
        { type: "EServiceArchivingRequestedByDelegate" },
        { type: "EServiceArchivingRequestRejectedByDelegator" },
        { type: "EServiceArchivingRequestApprovedByDelegator" },
        { type: "EServiceArchivingRequestCanceledByDelegate" },
        { type: "EServiceArchivingRequestCanceledByRevokedDelegation" },
        { type: "EServiceDescriptorRestoredToDraftByRevokedDelegation" },
      ];

      for (const event of events) {
        await handleMessageV2(
          {
            event_version: 2,
            version: 1,
            type: event.type,
            timestamp: new Date(),
            stream_id: "1",
            data: {},
          } as EServiceEventV2,
          operationsService,
          ctx,
          genericLogger,
        );

        expect(spy).toHaveBeenCalledWith(
          `Skip event ${event.type} (not relevant)`,
        );
      }

      expect(spy).toHaveBeenCalledTimes(events.length);
    });
  });
});
