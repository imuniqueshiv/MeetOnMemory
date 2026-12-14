const use = jest.fn();
const get = jest.fn();

jest.unstable_mockModule("express", () => ({
  default: {
    Router: () => ({ use, get }),
  },
}));

const userAuth = jest.fn();

jest.unstable_mockModule("../middleware/userAuth.js", () => ({
  default: userAuth,
}));

const getHeatmap = jest.fn();
const getTeamWorkload = jest.fn();

jest.unstable_mockModule("../controllers/meetingWorkloadController.js", () => ({
  getHeatmap,
  getTeamWorkload,
}));

await import("../routes/meetingWorkloadRoutes.js");

describe("meetingWorkloadRoutes authentication", () => {
  it("protects the workload routes with userAuth", () => {
    expect(use).toHaveBeenCalledWith(userAuth);
    expect(use.mock.invocationCallOrder[0]).toBeLessThan(
      get.mock.invocationCallOrder[0],
    );
  });

  it("keeps the heatmap and team handlers wired after authentication", () => {
    expect(get).toHaveBeenCalledWith("/heatmap", getHeatmap);
    expect(get).toHaveBeenCalledWith("/team", getTeamWorkload);
  });
});
