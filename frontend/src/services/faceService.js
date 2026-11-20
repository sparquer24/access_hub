import api from './api';

const FACE_API_BASE = '/api/v1';

/**
 * Builds the enrollment payload. One photo goes in img_b64; several photos of the
 * same person (e.g. frontal, slightly left, slightly right — max 5) go in images_b64.
 */
const enrollPayload = (entityId, images) =>
  Array.isArray(images)
    ? { entity_id: entityId, images_b64: images }
    : { entity_id: entityId, img_b64: images };

export const faceService = {
  /**
   * Enroll face for recognition (works for both employees and visitors)
   * Unified API endpoint for face enrollment
   * @param {string} entityId - Entity ID (Employee ID or Visitor ID)
   * @param {string|string[]} images - Base64 image, or up to 5 base64 images of the same person
   * @returns {Promise}
   */
  enrollFace: async (entityId, images) => {
    const response = await api.post(`${FACE_API_BASE}/face/enroll`, enrollPayload(entityId, images));
    return response.data;
  },

  /**
   * Enroll visitor face for VMS pipeline.
   * @param {string} entityId - Visitor ID
   * @param {string|string[]} images - Base64 image, or up to 5 base64 images of the same person
   * @returns {Promise}
   */
  enrollFaceVms: async (entityId, images) => {
    const response = await api.post(`${FACE_API_BASE}/face/enroll_VMS`, enrollPayload(entityId, images));
    return response.data;
  },

  /**
   * Re-run an employee's enrollment from the photos already stored.
   * Progress shows in the employee's face_enrollment_status.
   */
  retryEnrollment: async (employeeId) => {
    const response = await api.post(`${FACE_API_BASE}/face/enroll/${employeeId}/retry`);
    return response.data;
  },
};
