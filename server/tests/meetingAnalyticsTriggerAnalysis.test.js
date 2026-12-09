const meetingFindById = jest.fn();
const transcriptFindOne = jest.fn();
const analyticsFindOne = jest.fn();
const analyzeMeeting = jest.fn();

jest.unstable_mockModule("../models/meetingModel.js", () => ({
  default: { findById: meetingFindById },
}));

jest.unstable_mockModule("../models/transcriptModel.js", () => ({
  default: { findOne: transcriptFindOne },
}));

jest.unstable_mockModule("../models/MeetingAnalytics.js", () => ({
  default: { findOne: analyticsFindOne },
}));

jest.unstable_mockModule("../services/audioAnalyticsService.js", () => ({
  analyzeMeeting,
  getOrganizationAnalytics: jest.fn(),
}));

const { triggerAnalysis } =
  await import("../controllers/meetingAnalyticsController.js");

const meetingId = "507f1f77bcf86cd799439011";
const organizationId = "507f1f77bcf86cd799439033";

const createResponse = () => {
  const res = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
};

const request = {
  params: { meetingId },
  user: { organization: organizationId },
};

describe("triggerAnalysis transcript validation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    meetingFindById.mockResolvedValue({
      _id: meetingId,
      organization: organizationId,
    });
    analyticsFindOne.mockResolvedValue(null);
    analyzeMeeting.mockResolvedValue({});
  });

  it.each([
    ["a missing transcript", null],
    ["a transcript without segments", {}],
    ["a transcript with no segments", { segments: [] }],
  ])("rejects %s before starting analysis", async (_label, transcript) => {
    transcriptFindOne.mockResolvedValue(transcript);
    const res = createResponse();

    await triggerAnalysis(request, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "No transcript data available for analysis",
    });
    expect(analyzeMeeting).not.toHaveBeenCalled();
  });

  it("starts analysis and returns 202 when transcript segments exist", async () => {
    transcriptFindOne.mockResolvedValue({
      segments: [{ speaker: meetingId, timestamp: 0, duration: 10 }],
    });
    const res = createResponse();

    await triggerAnalysis(request, res);

    expect(analyzeMeeting).toHaveBeenCalledWith(meetingId);
    expect(res.status).toHaveBeenCalledWith(202);
    expect(res.json).toHaveBeenCalledWith({
      message: "Analysis started",
      status: "analyzing",
    });
  });
});
