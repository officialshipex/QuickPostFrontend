import { apiClient } from '../../services/apiClient';
import { SharedUploadModal } from './SharedUploadModal';
import { refreshNotifications } from '../../context/NotificationListContext';
import { useShippingMode } from '../../context/shippingMode';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function BulkUploadModal({ open, onClose }: Props) {
  // Cargo uploads B2B orders (boxes, ROV type) — its own sample sheet and upload route, same as
  // ShipexFrontend's bulk upload popup for B2B.
  const { isCargo } = useShippingMode();
  const base = isCargo ? '/b2b/bulkOrderUpload' : '/bulkOrderUpload';

  const handleDownloadSample = async () => {
    const res = await apiClient.get(`${base}/download-excel`, { responseType: 'blob' });
    const blob = new Blob([res.data], { type: String(res.headers['content-type'] ?? 'application/octet-stream') });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = isCargo ? 'Bulk_B2B_Order_Sample_Format.xlsx' : 'Bulk_Order_Sample_Format.xlsx';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  const handleUpload = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('file', file);
    let res;
    try {
      res = await apiClient.post(`${base}/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        validateStatus: (s: number) => s < 500,
      });
    } finally {
      // every finished upload — failed ones too, even a server error — has a bell entry now
      refreshNotifications();
    }
    const { message, error, successCount = 0, failedCount = 0 } = res.data || {};
    if (res.status === 207) {
      throw new Error(`${message} | ✅ ${successCount} success, ❌ ${failedCount} failed`);
    }
    if (res.status >= 400) {
      throw new Error(error || message || 'Upload failed');
    }
    return message || `✅ ${successCount} orders imported successfully!`;
  };

  return (
    <SharedUploadModal
      open={open}
      onClose={onClose}
      title={isCargo ? 'Bulk B2B Upload' : 'Bulk B2C Upload'}
      subtitle={isCargo
        ? 'Import your orders using an excel file'
        : 'Import your orders using an excel file. Tip: put a Catalogue SKU in Product SKU and leave its name, price, weight and size empty, they are filled from your Catalogue.'}
      chooseFileLabel="Choose Excel File"
      onDownloadSample={handleDownloadSample}
      onUpload={handleUpload}
    />
  );
}
