import React, { useEffect, useState } from "react";
import { format } from "date-fns";
import CustomFieldsEditor from "../meetings/CustomFieldsEditor";
import VenueMapPreview from "../meetings/VenueMapPreview";
import TagAutocomplete from "../meetings/TagAutocomplete";
import { customFieldApi } from "../../api/customFieldApi";
import { meetingApi } from "../../services";
import { toast } from "react-toastify";

const MeetingMetadata = ({ meeting, canEdit = false }) => {
  const [tags, setTags] = useState(meeting?.tags || []);
  const [draftTags, setDraftTags] = useState(meeting?.tags || []);
  const [isEditingTags, setIsEditingTags] = useState(false);
  const [isSavingTags, setIsSavingTags] = useState(false);

  useEffect(() => {
    const nextTags = meeting?.tags || [];
    setTags(nextTags);
    setDraftTags(nextTags);
  }, [meeting?._id, meeting?.tags]);

  if (!meeting) return null;

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    try {
      return format(new Date(dateString), "MMM dd, yyyy 'at' h:mm a");
    } catch {
      return "N/A";
    }
  };

  const formatDuration = (minutes) => {
    if (!minutes) return "N/A";
    if (minutes < 60) return `${minutes} minutes`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  };

  const metadataItems = [
    {
      label: "Organization",
      value: meeting.organization || "Not specified",
      icon: (
        <svg
          className="w-4 h-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
          />
        </svg>
      ),
    },
    {
      label: "Created By",
      value: meeting.uploadedBy || "Unknown",
      icon: (
        <svg
          className="w-4 h-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
          />
        </svg>
      ),
    },
    {
      label: "Upload Date",
      value: formatDate(meeting.createdAt),
      icon: (
        <svg
          className="w-4 h-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
      ),
    },
    {
      label: "Meeting Date",
      value: formatDate(meeting.date),
      icon: (
        <svg
          className="w-4 h-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
      ),
    },
    {
      label: "Duration",
      value: formatDuration(meeting.duration),
      icon: (
        <svg
          className="w-4 h-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      ),
    },
    {
      label: "Meeting Type",
      value: meeting.meetingType || "conference",
      icon: (
        <svg
          className="w-4 h-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"
          />
        </svg>
      ),
    },
    {
      label: "Location",
      value: meeting.location || "Not specified",
      icon: (
        <svg
          className="w-4 h-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
          />
        </svg>
      ),
    },
    ...(meeting.venue
      ? [
          {
            label: "Venue",
            value: meeting.venue,
            icon: (
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                />
              </svg>
            ),
          },
        ]
      : []),
  ];

  const handleSaveTags = async () => {
    try {
      setIsSavingTags(true);
      const response = await meetingApi.updateMeeting(meeting._id, {
        tags: draftTags,
      });
      if (response.data?.success) {
        setTags(draftTags);
        setIsEditingTags(false);
        toast.success("Tags updated successfully");
      } else {
        toast.error(response.data?.message || "Failed to update tags");
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update tags");
    } finally {
      setIsSavingTags(false);
    }
  };

  const handleCancelTagEdit = () => {
    setDraftTags(tags);
    setIsEditingTags(false);
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
        <svg
          className="w-5 h-5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
        Meeting Metadata
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {metadataItems.map((item, index) => (
          <div key={index} className="flex items-start gap-3">
            <div className="text-gray-400 mt-0.5">{item.icon}</div>
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">
                {item.label}
              </p>
              <p className="text-sm text-gray-900 font-medium">{item.value}</p>
            </div>
          </div>
        ))}
      </div>

      {meeting.venue && (
        <div className="mt-6 pt-4 border-t border-gray-200">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-3">
            Venue Location & Map
          </p>
          <VenueMapPreview
            venue={meeting.venue}
            coordinates={meeting.venueCoordinates}
          />
        </div>
      )}

      {(tags.length > 0 || canEdit) && (
        <div className="mt-4 pt-4 border-t border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-gray-500 uppercase tracking-wide">
              Tags
            </p>
            {canEdit && !isEditingTags && (
              <button
                type="button"
                onClick={() => {
                  setDraftTags(tags);
                  setIsEditingTags(true);
                }}
                className="text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                {tags.length > 0 ? "Edit tags" : "Add tags"}
              </button>
            )}
          </div>

          {isEditingTags ? (
            <div className="space-y-3">
              <TagAutocomplete
                selectedTags={draftTags}
                setSelectedTags={setDraftTags}
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveTags}
                  disabled={isSavingTags}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {isSavingTags ? "Saving..." : "Save tags"}
                </button>
                <button
                  type="button"
                  onClick={handleCancelTagEdit}
                  disabled={isSavingTags}
                  className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : tags.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {tags.map((tag, index) => (
                <span
                  key={index}
                  className="px-3 py-1 bg-blue-50 text-blue-700 text-xs font-medium rounded-full"
                >
                  {tag}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500">No tags added yet.</p>
          )}
        </div>
      )}

      {/* Custom Fields Badges Display */}
      {meeting.customFields && meeting.customFields.length > 0 && (
        <div
          data-testid="meeting-custom-fields-display"
          className="mt-4 pt-4 border-t border-gray-200"
        >
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-2">
            Custom Metadata
          </p>
          <div className="flex flex-wrap gap-2">
            {meeting.customFields.map((field, index) => (
              <div
                key={field._id || index}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-purple-50 text-purple-800 border border-purple-200 text-xs font-medium rounded-lg"
              >
                <span className="font-semibold">
                  {field.name || field.key}:
                </span>
                <span>{String(field.value)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {meeting.organization && (
        <div className="mt-6 pt-4 border-t border-gray-200">
          <CustomFieldsEditor
            orgId={meeting.organization}
            meetingId={meeting._id}
            onChange={async (fields, isValid) => {
              if (isValid && fields.length > 0) {
                try {
                  await customFieldApi.setMeetingFields(
                    meeting._id,
                    meeting.organization,
                    fields,
                  );
                } catch (err) {
                  console.error(err);
                  toast.error("Failed to update custom fields");
                }
              }
            }}
          />
        </div>
      )}
    </div>
  );
};

export default MeetingMetadata;
