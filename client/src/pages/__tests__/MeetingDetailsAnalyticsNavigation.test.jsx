/**
 * MeetingDetailsAnalyticsNavigation.test.jsx
 *
 * Verifies the Meeting Analytics action introduced for Issue #2736 navigates
 * to the mounted per-meeting analytics route.
 */
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MeetingDetails from "../MeetingDetails.jsx";
import { meetingApi } from "../../services";
import AppContent from "../../context/AppContent";
import { RBACProvider } from "../../context/RBACContext.jsx";

const mockNavigate = vi.fn();

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock("../../components/Navbar.jsx", () => ({
  default: () => <nav data-testid="app-navbar">App Navbar</nav>,
}));

vi.mock("@clerk/clerk-react", () => ({
  useUser: () => ({
    user: { id: "user_123", publicMetadata: { dbUserId: "db_123" } },
  }),
}));

vi.mock("../../services", () => ({
  meetingApi: {
    getMeetingById: vi.fn(),
    deleteMeeting: vi.fn(),
    updateMeeting: vi.fn(),
  },
}));

vi.mock("../../services/briefingApi", () => ({
  getBriefing: vi.fn().mockResolvedValue({ data: null }),
}));

vi.mock("../../components/meeting-details/MeetingHeader", () => ({
  default: ({ meeting }) => (
    <div data-testid="meeting-header">{meeting?.title}</div>
  ),
}));
vi.mock("../../components/meeting-details/SeriesNavigation", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/MeetingSummary", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/MinutesApproval", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/MeetingCollaborativeNotes", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/PersonalNotes", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/MeetingTranscript", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/SpeakerAttribution", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/MeetingParticipants", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/MeetingAgenda", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/MeetingMetadata", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/MeetingActions", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/TranscriptAnnotations", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/RsvpPanel", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/KeyMomentsPanel", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/HighlightReel", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/SentimentTimeline", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/MeetingGoalsPanel", () => ({
  default: () => null,
}));
vi.mock("../../components/shared-links/ShareModal", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/MeetingFollowUpBanner", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/PresentMode", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/PrepChecklist", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/SpeakingTimeBreakdown", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/CarryForwardConfig", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/RoleRotationConfig", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/DuplicateDetectionPanel", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/MeetingTimeline", () => ({
  default: () => null,
}));
vi.mock("../../components/MeetingPresentationTimeline", () => ({
  default: () => null,
}));
vi.mock("../../components/summaries/RecapStoryViewer", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/BriefingBanner", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/CompareButton", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/AgendaBuilder", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/IcebreakerSection", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/GuestAccessManager", () => ({
  default: () => null,
}));
vi.mock("../../components/MeetingReadiness", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/FollowUpThreads", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/CommentSection", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/PollSection", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/FeedbackForm", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/AgendaTimer", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/AgendaPacingReport", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/ClipManager", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/TopicSummary", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/AttachmentPanel", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/DigestActions", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/HealthScoreCard", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/MeetingRisksPanel", () => ({
  default: () => null,
}));
vi.mock("../../components/export/ExportDialog", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/RetentionQuizSection", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/ResourceConflictsPanel", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/SkillEndorsementModal", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/DebriefQAPanel", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/LiveQAPanel", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/DelegationPanel", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/MeetingNudgesTab.jsx", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/ConvertToAsyncModal", () => ({
  default: () => null,
}));
vi.mock("../../components/MeetingDetails/ParticipantContributions", () => ({
  default: () => null,
}));
vi.mock("../../components/MeetingDetails/ContributionSummaryPanel", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/MeetingCostCard", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/AbsenteeBriefingCard", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/PrintMomModal.jsx", () => ({
  default: () => null,
}));
vi.mock("../meeting-details/TransferOwnershipModal", () => ({
  default: () => null,
}));
vi.mock("../../components/actionItems/ActionItemsList", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/DecisionVotingPanel", () => ({
  default: () => null,
}));
vi.mock("../../components/meetings/MindMapBoard", () => ({
  default: () => null,
}));
vi.mock("../../components/meeting-details/RetrospectiveBoard", () => ({
  default: () => null,
}));

const appContextValue = {
  userData: { _id: "user_123", role: "member" },
  backendUrl: "http://localhost:5000",
};

const renderDetails = (role = "member") =>
  render(
    <AppContent.Provider
      value={{
        ...appContextValue,
        userData: { ...appContextValue.userData, role },
      }}
    >
      <RBACProvider userRole={role}>
        <MemoryRouter initialEntries={["/meeting/meeting-analytics-123"]}>
          <Routes>
            <Route path="/meeting/:id" element={<MeetingDetails />} />
          </Routes>
        </MemoryRouter>
      </RBACProvider>
    </AppContent.Provider>,
  );

describe("MeetingDetails analytics navigation (#2736)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    meetingApi.getMeetingById.mockResolvedValue({
      data: {
        success: true,
        meeting: {
          _id: "meeting-analytics-123",
          title: "Analytics Test Meeting",
          date: "2026-08-20T10:00:00.000Z",
          duration: 30,
          status: "completed",
          description: "A test meeting.",
          transcript: "",
          uploadedBy: "db_123",
          organization: { _id: "org-1", name: "Test Org" },
          participants: [],
        },
      },
    });
  });

  it("renders a Meeting Analytics action in the meeting details toolbar", async () => {
    renderDetails();

    const button = await screen.findByTestId("view-meeting-analytics-btn");
    expect(button).toHaveTextContent("Meeting Analytics");
  });

  it("navigates to /meeting/:id/analytics when the action is clicked", async () => {
    renderDetails();

    fireEvent.click(await screen.findByTestId("view-meeting-analytics-btn"));

    expect(mockNavigate).toHaveBeenCalledWith(
      "/meeting/meeting-analytics-123/analytics",
    );
  });

  it.each(["viewer", "guest"])(
    "hides the Meeting Analytics action for a %s without reports:view",
    async (role) => {
      renderDetails(role);

      await screen.findByTestId("meeting-header");
      expect(
        screen.queryByTestId("view-meeting-analytics-btn"),
      ).not.toBeInTheDocument();
    },
  );
});
